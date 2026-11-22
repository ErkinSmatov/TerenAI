import { useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ACCESS_LOG_THROTTLE_MS,
  type AccessSection,
} from "@/lib/observers/accessLog";
import tryCatch from "@/lib/utils/tryCatch";
import logError from "@/lib/utils/logError";

// D-06: журнал пишется при монтировании экрана и раз в 15 минут, пока он
// открыт. Query остаются реактивными; ошибка журнала экран не блокирует.
export default function useLogObserverAccess(
  patientId: Id<"users"> | undefined,
  sections: readonly AccessSection[]
): void {
  const logAccess = useMutation(api.observers.logAccess.default);
  // Ключ вместо массива, чтобы новый массив на каждый рендер не перезапускал эффект.
  const sectionsKey = sections.join(",");

  useEffect(() => {
    if (!patientId) return;
    const list = sectionsKey.split(",") as AccessSection[];

    const log = async () => {
      const { error } = await tryCatch(logAccess({ patientId, sections: list }));
      if (error) logError("useLogObserverAccess error", error);
    };

    void log();
    const interval = setInterval(() => {
      void log();
    }, ACCESS_LOG_THROTTLE_MS);
    return () => {
      clearInterval(interval);
    };
  }, [patientId, sectionsKey, logAccess]);
}
