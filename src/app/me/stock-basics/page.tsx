import type { Metadata } from "next";
import { StockBasicsCourse } from "./StockBasicsCourse";

export const metadata: Metadata = { title: "股票基础知识 · 见势" };

export default function StockBasicsPage() {
  return <StockBasicsCourse />;
}
