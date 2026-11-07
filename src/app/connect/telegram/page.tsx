"use client";
import { AccountIdentity } from "@/components/AccountIdentity";
import { TelegramLink } from "@/components/TelegramLink";
export default function TelegramPage() {
  return <AccountIdentity><main className="main"><h1>Connect Telegram</h1><p>Staging connection · your production workspace is unchanged.</p><TelegramLink /><a href="/">Return to workspace</a></main></AccountIdentity>;
}
