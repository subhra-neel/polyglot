"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isCourseLanguage } from "../../../content-pipeline/languages";
import { LANGUAGE_COOKIE } from "@/lib/language";

/** Switches the course (Kannada, Tamil) and opens its path. */
export async function switchLanguage(formData: FormData) {
  const code = formData.get("language");
  if (isCourseLanguage(code)) {
    (await cookies()).set(LANGUAGE_COOKIE, code, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  redirect("/learn");
}
