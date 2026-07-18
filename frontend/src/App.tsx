import React, { useState, useEffect } from "react";
import { Home } from "./app/screens/Home";
import { SendMoney } from "./app/screens/SendMoney";
import { ReviewPayment } from "./app/screens/ReviewPayment";
import { PinEntry } from "./app/screens/PinEntry";
import { ResultSuccess } from "./app/screens/ResultSuccess";
import { ResultReview } from "./app/screens/ResultReview";
import { ResultBlocked } from "./app/screens/ResultBlocked";
import { History } from "./app/screens/History";
import { Login } from "./app/screens/auth/Login";
import { Signup } from "./app/screens/auth/Signup";
import { getSession, signOut, ensureSchema, getBankAccountBalance, updateBankAccountBalance } from "./app/lib/supabase";
import { Shield, Landmark, LogOut, User as UserIcon } from "lucide-react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [authState, setAuthState] = useState<"loading" | "login" | "signup" | "authenticated">("loading");
  const [appScreen, setAppScreen] = useState<string>("home");
  const [appNavData, setAppNavData] = useState<any>(null);
  const [balance, setBalance] = useState<number>(85420.50);

  // Initialize schema & check existing session with 5 minutes activity timeout
  useEffect(() => {
    (async () => {
      try {
        await ensureSchema();
        const session = await getSession();
        if (session?.user) {
          const lastActivity = localStorage.getItem("sentinel_last_activity");
          const now = Date.now();
          
          if (lastActivity && now - parseInt(lastActivity) > 5 * 60 * 1000) {
            console.log("Session expired. Logging out.");
            await signOut();
            setUser(null);
            setAuthState("login");
            localStorage.removeItem("sentinel_last_activity");
          } else {
            localStorage.setItem("sentinel_last_activity", now.toString());
            setUser(session.user);
            setAuthState("authenticated");
          }
        } else {
          setAuthState("login");
        }
      } catch (e) {
        setAuthState("login");
      }
    })();
  }, []);

  // Fetch balance from Supabase upon authentication
  useEffect(() => {
    if (authState === "authenticated" && user?.id) {
      (async () => {
        const bal = await getBankAccountBalance(user.id);
        setBalance(bal);
      })();
    }
  }, [authState, user]);

  const handleNavigate = (screen: string, data?: any) => {
    localStorage.setItem("sentinel_last_activity", Date.now().toString());
    setAppScreen(screen);
    setAppNavData(data);
    if (screen === "success" && data?.txPayload) {
      const amount = data.txPayload.amount;
      setBalance(prev => {
        const newBal = prev - amount;
        if (user?.id) {
          updateBankAccountBalance(user.id, newBal).catch(err => {
            console.warn("Failed to update balance in Supabase:", err);
          });
        }
        return newBal;
      });
    }
  };

  const handleLogout = async () => {
    await signOut();
    setUser(null);
    setAuthState("login");
    setAppScreen("home");
    setBalance(85420.50);
    localStorage.removeItem("sentinel_last_activity");
  };

  // If authenticated but we want to display metadata details in the app
  const upiId = user?.user_metadata?.upi_id || "demo@ybl";
  const name = user?.user_metadata?.name || "Demo User";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100 flex flex-col font-sans text-slate-900">
      {/* Header */}
      <header className="sticky top-0 bg-white border-b border-slate-200/80 px-6 py-3.5 z-40 shadow-sm flex justify-between items-center">
        <div className="flex items-center gap-2.5">
          <div className="bg-blue-600 p-2 rounded-xl text-white shadow-sm">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-900">SentinelPay</h1>
            <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100 uppercase tracking-wide">
              AI Fraud Protection
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {authState === "authenticated" && (
            <div className="flex items-center gap-2 mr-2">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-bold text-slate-700">{name}</span>
                <span className="text-[9px] text-slate-500 font-semibold">{upiId}</span>
              </div>
              <button
                onClick={handleLogout}
                title="Log Out"
                className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded-xl active:scale-95 transition-all"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 bg-amber-50 border border-amber-100 text-amber-700 font-bold text-[10px] px-3 py-1.5 rounded-full">
            <Landmark className="w-3.5 h-3.5 text-amber-500" />
            SANDBOX
          </div>
        </div>
      </header>

      {/* Mobile device frame */}
      <main className="flex-1 p-4 md:p-8 flex items-center justify-center">
        <div className="w-full max-w-sm bg-white border border-slate-200/90 shadow-2xl rounded-[2.5rem] overflow-hidden min-h-[620px] flex flex-col relative">
          {/* Camera notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-900 rounded-b-2xl z-50 flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-800" />
          </div>

          <div className="flex-1 mt-6 overflow-y-auto min-h-[560px]">
            {authState === "loading" && (
              <div className="flex flex-col items-center justify-center min-h-[500px] gap-2 text-slate-500">
                <div className="w-10 h-10 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
                <span className="text-xs font-bold mt-2">Securing connection...</span>
              </div>
            )}

            {authState === "login" && (
              <Login
                onLogin={(u) => {
                  setUser(u);
                  setAuthState("authenticated");
                }}
                onGoSignup={() => setAuthState("signup")}
              />
            )}

            {authState === "signup" && (
              <Signup
                onSignupSuccess={(u) => {
                  setUser(u);
                  setAuthState("authenticated");
                }}
                onGoLogin={() => setAuthState("login")}
              />
            )}

            {authState === "authenticated" && (
              <div className="px-6 pb-4 pt-4">
                {appScreen === "home"         && <Home onNavigate={handleNavigate} userBalance={balance} user={user} onLogout={handleLogout} />}
                {appScreen === "send"         && <SendMoney onNavigate={handleNavigate} navigationData={appNavData} />}
                {appScreen === "review"       && <ReviewPayment onNavigate={handleNavigate} navigationData={appNavData} />}
                {appScreen === "pin"          && <PinEntry onNavigate={handleNavigate} navigationData={appNavData} user={user} />}
                {appScreen === "success"      && <ResultSuccess onNavigate={handleNavigate} navigationData={appNavData} />}
                {appScreen === "review_result"&& <ResultReview onNavigate={handleNavigate} navigationData={appNavData} />}
                {appScreen === "blocked"      && <ResultBlocked onNavigate={handleNavigate} navigationData={appNavData} />}
                {appScreen === "history"      && <History onNavigate={handleNavigate} navigationData={appNavData} />}
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200/80 px-6 py-4 text-center text-xs text-slate-400 font-medium">
        SentinelPay AI · Sandboxed UPI Simulation · 2026
      </footer>
    </div>
  );
}
