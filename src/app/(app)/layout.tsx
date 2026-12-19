import { Suspense } from "react";
import { LanguageProvider } from "@/components/language-provider";
import { ListSkeleton } from "@/components/screen";
import { TabBar } from "@/components/tab-bar";
import { getLanguage } from "@/lib/language";

/**
 * Frame for the signed-in app. The proxy has already turned away anyone
 * without a session. The course language (Kannada or Tamil) comes from a
 * cookie, so the page is read inside a Suspense boundary; the tab bar
 * renders instantly.
 */
async function LanguageScope({ children }: { children: React.ReactNode }) {
  return <LanguageProvider code={await getLanguage()}>{children}</LanguageProvider>;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto w-full max-w-md flex-1 px-6 pb-32 pt-10">
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <LanguageScope>{children}</LanguageScope>
        </Suspense>
      </main>
      <TabBar />
    </>
  );
}
