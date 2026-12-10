import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/shared/ui/card";

/** The frame shared by the pages a buyer lands on after Stripe. */
export function ResultCard({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="flex flex-col gap-1">
            {children}
          </CardDescription>
          <Link href="/" className={buttonVariants({ className: "mt-2" })}>
            Continue shopping
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
