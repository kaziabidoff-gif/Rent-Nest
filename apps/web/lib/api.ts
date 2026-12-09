export type Listing = { id:string; title:string; description:string; listingType:string; propertyType:string; status?:string; address:string; city:string; area:string|null; price:string; currency:string; latitude?:string|null; longitude?:string|null; publicLatitude:string|null; publicLongitude:string|null; media:Array<{fileUrl:string|null}>; longTermDetails:{bedrooms:number|null; bathrooms:number|null; floorAreaSqft:string|null; floorNumber?:number|null; furnished?:boolean|null; availableFrom?:string|null; minimumLeaseMonths?:number|null; securityDeposit?:string|null}|null; amenities:Array<{name:string}> };
export type LongTermListingPayload = { title:string; description:string; propertyType:string; address:string; city:string; area:string; latitude:string|number; longitude:string|number; price:string; bedrooms:number; bathrooms:number; floorAreaSqft:string; furnished:boolean; availableFrom:string; floorNumber:number|null; minimumLeaseMonths:number|null; securityDeposit:string|null };
export type ApiFieldError = { field:string; message:string };
export class ApiError extends Error { constructor(message:string, public readonly details:ApiFieldError[] = []) { super(message); } }
const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export async function getListings(query=""): Promise<Listing[]> { const response=await fetch(`${baseUrl}/api/v1/listings${query}`,{next:{revalidate:30}}); if(!response.ok) throw new Error("LISTINGS_UNAVAILABLE"); const body=await response.json() as {data:Listing[]}; return body.data; }
export async function getListing(id:string): Promise<Listing|null> { const response=await fetch(`${baseUrl}/api/v1/listings/${id}`,{next:{revalidate:30}}); if(response.status===404)return null; if(!response.ok)throw new Error("LISTING_UNAVAILABLE"); const body=await response.json() as {data:Listing}; return body.data; }
export async function getMapListings(query=""): Promise<Listing[]> { const response=await fetch(`${baseUrl}/api/v1/listings${query}`,{cache:"no-store"}); if(!response.ok)throw new Error("LISTINGS_UNAVAILABLE"); const body=await response.json() as {data:Listing[]}; return body.data; }
async function providerRequest<T>(path:string, token:string, method="GET", data?:LongTermListingPayload):Promise<T> {
  const response=await fetch(`${baseUrl}/api/v1/listings${path}`,{method,headers:{Authorization:`Bearer ${token}`,...(data?{"Content-Type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const body=await response.json().catch(()=>null) as {data?:T;error?:{message?:string;details?:ApiFieldError[]}}|null;
  if(!response.ok)throw new ApiError(body?.error?.message??`Request failed (${response.status}).`,body?.error?.details??[]);
  return body?.data as T;
}
export function getMyListings(token:string):Promise<Listing[]>{return providerRequest<Listing[]>("/me",token);}
export function createLongTermListing(token:string,data:LongTermListingPayload):Promise<Listing>{return providerRequest<Listing>("",token,"POST",data);}
export function updateLongTermListing(token:string,id:string,data:LongTermListingPayload):Promise<Listing>{return providerRequest<Listing>(`/${encodeURIComponent(id)}`,token,"PATCH",data);}
