import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ApolloProvider } from "@apollo/client/react";
import { BrowserRouter } from "react-router-dom";
import "@/i18n/i18n";
import { Toaster } from "@/components/ui/sonner";
import { apolloClient } from "@/lib/apollo";
import { LocaleProvider } from "@/providers/locale-provider";
import { SessionProvider } from "@/providers/session-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <ApolloProvider client={apolloClient}>
        <BrowserRouter>
          <LocaleProvider>
            <SessionProvider>
              <App />
              <Toaster richColors position="top-center" />
            </SessionProvider>
          </LocaleProvider>
        </BrowserRouter>
      </ApolloProvider>
    </ThemeProvider>
  </StrictMode>,
);
