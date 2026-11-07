import { AccountIdentity } from "@/components/AccountIdentity";
import { TelegramLink } from "@/components/TelegramLink";
export default function TelegramPage() {
  return <AccountIdentity><main className="main"><h1>Connect Telegram</h1><p>{process.env.VERCEL_ENV === "production" ? "Connect Professor to your private Telegram chat." : "Test connection · your production workspace is unchanged."}</p><TelegramLink /><a href="/">Return to workspace</a></main></AccountIdentity>;
}
