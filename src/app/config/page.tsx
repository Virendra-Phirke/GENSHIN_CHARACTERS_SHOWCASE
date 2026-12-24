import type { Metadata } from "next";
import ConfigPageClient from "@/components/config/config-page-client";

export const metadata: Metadata = {
  title: "Config",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ConfigPage() {
  return <ConfigPageClient />;
}
