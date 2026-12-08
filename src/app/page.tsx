import React from "react";
import { HomeFeedClient } from "@/components/HomeFeedClient";
import { Masthead } from "@/components/Masthead";
import { fetchAllArticles } from "@/lib/db/articles-store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { items: articles } = await fetchAllArticles();

  return (
    <>
      <Masthead />
      <HomeFeedClient initialArticles={articles} />
    </>
  );
}
