import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Refreshes call-related queries when the calls table changes. */
export function useCallsRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel("calls-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "calls" }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          qc.invalidateQueries({ queryKey: ["calls"] });
          qc.invalidateQueries({ queryKey: ["call-stats"] });
          qc.invalidateQueries({ queryKey: ["call"] });
        }, 800);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [qc]);
}
