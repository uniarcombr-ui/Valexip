import { redirect } from "next/navigation";

// Consumidores consultam seus cupons pelo QR Code e não precisam criar conta.
export default function RegisterPage() {
  redirect("/");
}
