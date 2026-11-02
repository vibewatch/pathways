export interface Artwork {
  id: string;
  title: string;
  creator: string;
  date: string;
  domain: string;
  collection: string;
  source_url: string;
  licence: string;
  licence_url: string;
  width: number;
  height: number;
  tile: string;
  full: string;
}

export const assetUrl = (path: string) =>
  `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/${path.replace(/^\//, "")}`;
