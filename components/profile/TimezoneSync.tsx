import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { AppState, AppStateStatus } from "react-native";
import { api } from "@/convex/_generated/api";
import logError from "@/lib/utils/logError";
import tryCatch from "@/lib/utils/tryCatch";
import { useAuthContext } from "@/context/AuthContext";

// Фаза 79: границы дня дневных агрегатов считаются в поясе пациента, поэтому
// сервер должен знать актуальное смещение. Отправляем при старте и при
// возврате в приложение, только если смещение изменилось.
export default function TimezoneSync() {
  const syncTimezone = useMutation(api.profiles.syncTimezone.default);
  const { isAuthenticated } = useAuthContext();
  const lastSentRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    const sync = async () => {
      const offset = new Date().getTimezoneOffset();
      if (offset === lastSentRef.current) return;
      const { error } = await tryCatch(
        syncTimezone({ timezoneOffsetMinutes: offset })
      );
      if (error) {
        logError("TimezoneSync error", error);
        return;
      }
      lastSentRef.current = offset;
    };

    void sync();

    const subscription = AppState.addEventListener(
      "change",
      (state: AppStateStatus) => {
        if (state === "active") void sync();
      }
    );

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated, syncTimezone]);

  return null;
}
