import type { Metadata } from "next";
import { ThermometerClient } from "./ThermometerClient";

export const metadata: Metadata = {
  title: "红利温度计 · 见势",
  description: "查看中证红利、沪深300、中证500估值温度计与红利低波指数历史走势。",
};

export default function DividendThermometerPage() {
  return <ThermometerClient />;
}
