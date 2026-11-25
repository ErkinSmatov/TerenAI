import Button from "@/components/ui/Button";
import {
  isOnboardingDataComplete,
  useOnboardingContext,
} from "@/context/OnboardingContext";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import OTPInput, { OTPInputHandle } from "@/components/ui/OTPInput";
import SafeArea, { useSafeArea } from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import createAccurateInterval from "@/lib/utils/createAccurateInterval";
import getColor from "@/lib/ui/getColor";
import { useThemeContext } from "@/context/ThemeContext";
import tryCatch from "@/lib/utils/tryCatch";
import { ConvexError } from "convex/values";
import {
  getOtpErrorMessage,
  type PhoneOtpProvider,
} from "@/lib/auth/otpErrorMessage";
import { getOtpLength } from "@/lib/auth/otpLength";
import { useAuthContext } from "@/context/AuthContext";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import { Toast } from "@/components/ui/Toast";

const channelNames: Record<string, string> = {
  "whatsapp-otp": "WhatsApp",
  "telegram-otp": "Telegram",
};

export default function ConfirmPhoneScreen() {
  const { theme } = useThemeContext();
  const router = useRouter();
  const { signIn, isAuthenticated } = useAuthContext();
  const { phone, provider } = useLocalSearchParams<{
    phone: string;
    provider: string;
  }>();
  const insets = useSafeArea();
  const { data, targets } = useOnboardingContext();
  const completeOnboarding = useMutation(
    api.profiles.completeOnboarding.default,
  );

  const inputRef = useRef<OTPInputHandle>(null);
  const [resendIn, setResendIn] = useState(0);
  const resendTimerRef = useRef<ReturnType<
    typeof createAccurateInterval
  > | null>(null);
  // Ждём, пока signIn(code) реально сменит isAuthenticated, прежде чем звать
  // authenticated-мутацию: сразу после resolve signIn() Convex-клиент ещё не
  // успевает применить токен к соединению, и completeOnboarding падает с
  // Unauthorized (гонка). В остальных флоу (Google/гость) между signIn и
  // completeOnboarding естественно проходит несколько рендеров — здесь этого
  // нет, поэтому ждём isAuthenticated явно.
  const [isSignedIn, setIsSignedIn] = useState(false);
  const hasStartedCompletionRef = useRef(false);
  // Вход уже выполнен, но завершить онбординг не удалось (сеть, валидация):
  // показываем «Повторить», код повторно вводить не нужно (он одноразовый).
  const [completionFailed, setCompletionFailed] = useState(false);
  const [completionAttempt, setCompletionAttempt] = useState(0);

  const otpLength = getOtpLength(provider);
  const channelName = channelNames[provider] ?? "мессенджер";

  // Ревьюер App Store: входим сразу, без ввода кода.
  const hasStartedReviewerSignInRef = useRef(false);
  useEffect(() => {
    if (provider !== "phone-review" || !phone) return;
    if (hasStartedReviewerSignInRef.current) return;
    hasStartedReviewerSignInRef.current = true;
    void (async () => {
      const { error } = await tryCatch(signIn(provider, { phone }));
      if (error) {
        Toast.show({ text: "Не удалось войти", variant: "error" });
        return;
      }
      setIsSignedIn(true);
    })();
  }, [provider, phone, signIn]);

  const handleSubmit = async (code: string) => {
    if (code.length !== otpLength) {
      inputRef.current?.flashError();
      return;
    }

    if (!phone || !provider) {
      inputRef.current?.flashError();
      return;
    }

    const { error } = await tryCatch(signIn(provider, { phone, code }));
    if (error) {
      inputRef.current?.flashError();
      return;
    }
    setIsSignedIn(true);
  };

  useEffect(() => {
    if (!isSignedIn || !isAuthenticated || hasStartedCompletionRef.current) {
      return;
    }
    hasStartedCompletionRef.current = true;

    void (async () => {
      if (isOnboardingDataComplete(data)) {
        const { error } = await tryCatch(completeOnboarding({ data, targets }));
        if (error) {
          Toast.show({
            text: "Не удалось завершить вход. Проверьте соединение и повторите",
            variant: "error",
          });
          hasStartedCompletionRef.current = false;
          setCompletionFailed(true);
          return;
        }
      }
      if (router.canDismiss()) router.dismissAll();
      router.replace("/app");
    })();
    // completionAttempt запускает эффект заново после «Повторить».
  }, [
    isSignedIn,
    isAuthenticated,
    data,
    targets,
    completeOnboarding,
    router,
    completionAttempt,
  ]);

  const startResendCountdown = () => {
    if (resendIn > 0) return;

    resendTimerRef.current?.stop();

    setResendIn(59);
    const timer = createAccurateInterval(() => {
      setResendIn((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 0) {
          timer.stop();
          resendTimerRef.current = null;
        }
        return next;
      });
    }, 1000);

    resendTimerRef.current = timer;
    timer.start();
  };

  const handleResend = async () => {
    if (!phone || !provider || resendIn > 0) return;
    const { error } = await tryCatch(signIn(provider, { phone }));
    if (!error) {
      startResendCountdown();
    } else {
      const { text } = getOtpErrorMessage(
        error instanceof ConvexError ? error.data : undefined,
        provider as PhoneOtpProvider,
      );
      Toast.show({ text, variant: "error" });
    }
  };

  useEffect(() => {
    return () => {
      resendTimerRef.current?.stop();
    };
  }, []);

  return (
    <ScreenMain edges={[]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={-insets.bottom + 16}
      >
        <ScreenHeader>
          <ScreenHeaderBackButton />
          <ScreenHeaderTitle title="Вход" />
        </ScreenHeader>

        <SafeArea edges={["left", "right"]}>
          <ScreenMainTitle
            title="Подтвердите номер"
            description={`Введите код, который мы только что отправили в ${channelName} на ${phone}`}
          />

          <OTPInput
            ref={inputRef}
            length={otpLength}
            onFilled={(code) => void handleSubmit(code)}
            autoFocus
          />

          {completionFailed ? (
            <Button
              size="md"
              onPress={() => {
                setCompletionFailed(false);
                setCompletionAttempt((n) => n + 1);
              }}
            >
              Повторить
            </Button>
          ) : null}

          <View style={styles.footerText}>
            <Text size="14" color={getColor("mutedForeground", undefined, theme)}>
              Не получили код?
            </Text>
            <Button
              size="sm"
              variant="text"
              disabled={resendIn > 0}
              onPress={() => void handleResend()}
              hitSlop={16}
              textProps={{
                style: {
                  color: resendIn > 0 ? getColor("mutedForeground", undefined, theme) : undefined,
                  borderBottomColor:
                    resendIn > 0 ? getColor("mutedForeground", undefined, theme) : undefined,
                },
              }}
            >
              {resendIn > 0
                ? `Отправить снова (${resendIn})`
                : "Отправить снова"}
            </Button>
          </View>
        </SafeArea>

        <ScreenFooter style={{ boxShadow: [] }}>
          <ScreenFooterButton onPress={() => inputRef.current?.flashError()}>
            Продолжить
          </ScreenFooterButton>
        </ScreenFooter>
      </KeyboardAvoidingView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingVertical: 20,
    gap: 32,
  },
  footerText: {
    paddingTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
});
