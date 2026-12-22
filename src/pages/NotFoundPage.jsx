import React from "react";
import { Link } from "../ui";

// Shown for every address without a page: the server's 404 page, and links that lead nowhere inside the app.
export default function NotFoundPage() {
  return (
    <div className="dk-container page">
      <h1 className="dk-h1">Page not found</h1>
      <p className="mb-4">There is no page at this address. A company has a page once a state publishes a WARN notice from it.</p>
      <ul className="dk-list">
        <li><Link to="/companies">Layoffs by company</Link></li>
        <li><Link to="/states">Layoffs by state</Link></li>
        <li><Link to="/notices">Search all notices</Link></li>
        <li><Link to="/">US Layoffs Tracker</Link></li>
      </ul>
    </div>
  );
}
