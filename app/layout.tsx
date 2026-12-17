import "./style.css";
export const metadata = {
  title: "Swiggy Campus • Eat Smart. Spend Less. Together.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
