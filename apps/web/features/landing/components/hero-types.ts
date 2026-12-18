/** One slide of the landing slideshow. Built on the server from a published listing; plain data so it can cross to the client. */
export type HeroSlideData = {
  id: string;
  title: string;
  place: string;
  price: string;
  kind: string;
  facts: string[];
  imageUrl: string | null;
  href: string;
  icon: "home" | "spark" | "venue" | "stay";
};
