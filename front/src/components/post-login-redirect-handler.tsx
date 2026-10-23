import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { consumePostLoginRedirect } from "@/lib/post-login-redirect";

export function PostLoginRedirectHandler() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const target = consumePostLoginRedirect();
    if (!target) {
      return;
    }
    const current = `${location.pathname}${location.search}${location.hash}`;
    if (target !== current) {
      navigate(target, { replace: true });
    }
  }, [location.hash, location.pathname, location.search, navigate]);

  return null;
}
