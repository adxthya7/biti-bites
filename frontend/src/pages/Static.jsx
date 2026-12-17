import { Link } from "react-router-dom";
import { Page } from "../components/ui";

const Prose = ({ title, children }) => <Page title={title}><article className="mx-auto max-w-3xl space-y-4 [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_p]:text-ink/75 [&_li]:text-ink/75 [&_ul]:list-disc [&_ul]:pl-6"><h1 className="text-4xl font-bold">{title}</h1>{children}</article></Page>;
const Ext = ({ href, children }) => <a className="underline" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

export const About = () => (
  <Prose title="About BITI BITES">
    <p>BITI BITES helps you discover restaurants across India: browse by city, cuisine, price and opening hours, read what members say, then continue to Swiggy, Zomato or Google Maps to book or navigate.</p>
    <h2>How it works</h2>
    <ul>
      <li>Listings (name, address, cuisines, hours, cost for two) come from <Link to="/sources" className="underline">open data sources</Link> and can be out of date.</li>
      <li>Ratings and reviews come only from BITI BITES members. Many restaurants have none yet. We never invent or copy ratings.</li>
      <li>Booking buttons open the restaurant’s verified listing. When we haven’t verified one, the button says so and opens a search instead. We never guess a link.</li>
      <li>We don’t process reservations ourselves. Swiggy and Zomato handle the booking.</li>
    </ul>
    <p><Link to="/explore" className="font-semibold text-burgundy underline">Start exploring</Link></p>
  </Prose>
);

export const Sources = () => (
  <Prose title="Data sources">
    <p>Restaurant listings were provided to us as exports from <Ext href="https://indiarestros.com">IndiaRestros (indiarestros.com)</Ext>, whose <Ext href="https://indiarestros.com/downloads">data terms</Ext> allow personal and commercial use with credit. Each restaurant page links back to its source listing.</p>
    <p>Some names, locations, hours and cuisines originate from <Ext href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</Ext>, available under the <Ext href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database Licence (ODbL) 1.0</Ext>. Other fields in the source come from Overture Maps (CDLA Permissive 2.0) and public sources listed on <Ext href="https://indiarestros.com/sources">IndiaRestros’ sources page</Ext>.</p>
    <h2>What we changed</h2>
    <ul><li>Removed records without a usable name, city or in-India coordinates, and records located far from their stated city.</li><li>Merged repeated listings of the same outlet (same name within about 100 m).</li><li>Converted opening hours to a weekly schedule so “open now” works; hours we couldn’t read were dropped.</li><li>Re-labelled some chain restaurants the source had tagged as sweet shops.</li></ul>
    <h2>What isn’t in the data</h2>
    <p>Phone numbers, websites, photos, ambience, parking and outdoor seating. Filters for those are therefore not offered.</p>
    <h2>Corrections</h2>
    <p>If something is wrong, tell us and we’ll fix or hide the listing.</p>
  </Prose>
);

export const Terms = () => (
  <Prose title="Terms of Use">
    <p>By using BITI BITES you agree to these terms. This page is a starting template: have it reviewed by a lawyer before launch and add your company details.</p>
    <h2>Use of the service</h2><p>Information is provided as is and may change or be wrong. Check opening hours and prices with the restaurant. Bookings are made with third parties under their terms.</p>
    <h2>Community reviews</h2><p>Be honest and respectful. We may remove reviews that break these rules. You keep ownership of your content and grant us a licence to display it.</p>
    <h2>Data</h2><p>Listing data is licensed as described on the <Link className="underline" to="/sources">Data sources</Link> page. Don’t bulk-copy contact details for unsolicited messages.</p>
  </Prose>
);
export const Privacy = () => (
  <Prose title="Privacy Policy">
    <p>This page is a starting template: have it reviewed by a lawyer before launch and add your contact details.</p>
    <h2>What we collect</h2><ul><li>Account details: name, email, optional phone, photo and food preferences.</li><li>Your searches (to show popular cities and cuisines).</li><li>Your location only when you allow it. It is used to find nearby restaurants and is kept in your browser; it is sent to our server with each search but not stored.</li></ul>
    <h2>Third parties</h2><p>The map on restaurant pages is provided by OpenStreetMap. Booking and directions links open Swiggy, Zomato or Google Maps, which have their own privacy policies.</p>
    <h2>Your choices</h2><p>You can edit your profile, delete your reviews and remove favourites any time.</p>
  </Prose>
);
export const NotFound = () => (
  <Page title="Page not found"><div className="py-20 text-center"><p className="font-display text-7xl font-bold text-burgundy">404</p><p className="mt-3 text-ink/70">We couldn’t find that page.</p><Link to="/" className="btn btn-primary mt-6">Back home</Link></div></Page>
);
