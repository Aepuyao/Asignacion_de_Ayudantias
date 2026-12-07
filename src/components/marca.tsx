import Link from "next/link";

export function Marca({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="font-heading focus-visible:outline-ring rounded-md text-lg font-bold tracking-tight focus-visible:outline-3 focus-visible:outline-offset-2"
    >
      Ayudantías
    </Link>
  );
}
