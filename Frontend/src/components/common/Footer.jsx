import React from "react"
import { Link } from "react-router-dom"
import "../../styles/footer.css"

const Footer = () => {
  return (
    <footer className="stitch-footer">
      <div className="stitch-footer-inner">
        {/* Brand & Newsletter */}
        <div className="stitch-footer-brand-col">
          <h2 className="stitch-footer-logo-text">ShopSphere India</h2>
          <p className="stitch-footer-subtext">
            Bags, luggage, audio and home objects, delivered across India. Questions about an order? <Link to="/contact" className="stitch-footer-link">Contact support</Link>.
          </p>
        </div>

        {/* Links Columns */}
        <div className="stitch-footer-links-group">
          {/* SECTION 1: SHOP */}
          <div className="stitch-footer-col">
            <p className="stitch-footer-col-title">Shop</p>
            <Link to="/shop" className="stitch-footer-link">All products</Link>
            <Link to="/shop?sort=new" className="stitch-footer-link">New arrivals</Link>
            <Link to="/shop?sort=rating" className="stitch-footer-link">Top rated</Link>
            <Link to="/collections" className="stitch-footer-link">Collections</Link>
          </div>

          {/* SECTION 2: EXPLORE */}
          <div className="stitch-footer-col">
            <p className="stitch-footer-col-title">Explore</p>
            <Link to="/shop" className="stitch-footer-link">All collections</Link>
            <Link to="/shop?category=accessories" className="stitch-footer-link">Bags &amp; Carry</Link>
            <Link to="/shop?category=travel" className="stitch-footer-link">Cabin luggage</Link>
            <Link to="/shop?category=electronics" className="stitch-footer-link">Audio essentials</Link>
          </div>

          {/* SECTION 3: CUSTOMER CARE */}
          <div className="stitch-footer-col">
            <p className="stitch-footer-col-title">Customer care</p>
            <Link to="/contact" className="stitch-footer-link">Contact us</Link>
            <Link to="/help" className="stitch-footer-link">Help and FAQs</Link>
            <Link to="/orders" className="stitch-footer-link">Track an order</Link>
            <Link to="/help" className="stitch-footer-link">Returns and refunds</Link>
          </div>

        </div>
      </div>

      {/* Copyright */}
      <div className="stitch-footer-bottom">
        <p className="stitch-footer-copy">© {new Date().getFullYear()} ShopSphere</p>
      </div>
    </footer>
  )
}

export default Footer
