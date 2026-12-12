import type { Metadata } from "next";
import { FavouritesList } from "../components/favourites/favourites-list";

export const metadata: Metadata = { title: "Saved listings · Rent & Nest" };

export default function FavouritesPage() {
  return <FavouritesList />;
}
