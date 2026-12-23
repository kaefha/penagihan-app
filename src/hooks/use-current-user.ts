"use client";

import { useEffect, useState } from "react";
import { PROFILE_UPDATED_EVENT, type PublicUser } from "@/types/user";

export function useCurrentUser() {
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    let mounted = true;

    fetch("/api/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { user?: PublicUser };
      })
      .then((json) => {
        if (mounted && json?.user) {
          setUser(json.user);
        }
      })
      .catch(() => {
        // biarkan kosong bila belum terautentikasi
      });

    function handleProfileUpdated(event: Event) {
      const custom = event as CustomEvent<PublicUser>;
      if (custom.detail) {
        setUser(custom.detail);
      }
    }

    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    };
  }, []);

  return user;
}
