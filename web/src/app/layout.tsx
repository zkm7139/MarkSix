import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "新澳门六合彩",
  description: "新澳门六合彩历史数据、生肖预测和复盘看板",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <header className="topbar">
          <h1>新澳门六合彩</h1>
          <nav>
            <a href="/">生肖预测</a>
            <a href="/predictions">预测历史</a>
            <a href="/history">历史数据</a>
            <a href="/review">复盘</a>
          </nav>
        </header>
        <main className="container">{children}</main>
        <footer className="container kv">
          数据集：ashin005/chinese-lottery-open-data · CC BY 4.0 · 上游来源「新澳AI智算 1386668.com」
        </footer>
      </body>
    </html>
  );
}
