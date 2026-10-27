import { createFileRoute, redirect } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { meQueryOptions } from "../lib/auth.ts";

export const Route = createFileRoute("/")({
  // fetchMe only throws on a definite 401 or when offline with nothing cached.
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.fetchQuery(meQueryOptions);
    } catch {
      throw redirect({ to: "/dang-nhap" });
    }
  },
  component: Home,
});

function Home() {
  return (
    <Page>
      <Navbar title={<h1>Hôm nay</h1>} />
      <Block>Chưa có buổi tập. Phần 1 sẽ thêm giáo án.</Block>
    </Page>
  );
}
