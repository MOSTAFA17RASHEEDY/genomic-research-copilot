import { Outlet } from "react-router-dom";
import { Header } from "./components/Header";

export default function App() {
  return (
    <div className="min-h-screen bg-canvas font-serif text-body-md text-ink antialiased">
      <Header />
      <main className="pt-14">
        <Outlet />
      </main>
    </div>
  );
}
