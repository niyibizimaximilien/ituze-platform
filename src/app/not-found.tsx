import { NotFoundCard } from "@/components/layout/not-found-card";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="min-h-dvh">
      <NotFoundCard home="/" homeLabel="Go to Ituze" />
    </div>
  );
}
