import React, { useEffect, useMemo } from "react"
import { Link } from "react-router-dom"
import { useDispatch, useSelector } from "react-redux"
import {
  fetchProducts,
  selectAllProducts,
  selectProductsLoading
} from "../../redux/slices/productSlice"
import ProductCard from "../../components/product/ProductCard"
import { ProductSkeletonGrid } from "../../components/product/ProductSkeleton"
import "../../styles/pages.css"
import { inCategory } from "../../data/categories"

const CATEGORIES_SHOWCASE = [
  {
    id: "accessories",
    name: "Bags & Technical Carry",
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80",
    link: "/shop?category=accessories"
  },
  {
    id: "travel",
    name: "Precision Cabin Luggage",
    image: "https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?auto=format&fit=crop&w=800&q=80",
    link: "/shop?category=travel"
  },
  {
    id: "electronics",
    name: "Acoustic Audio & Tech",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
    link: "/shop?category=electronics"
  },
  {
    id: "home",
    name: "Living & Studio Objects",
    image: "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80",
    link: "/shop?category=home"
  }
]

const Home = () => {
  const dispatch = useDispatch()
  const products = useSelector(selectAllProducts)
  const loading = useSelector(selectProductsLoading)


  useEffect(() => {
    dispatch(fetchProducts())
  }, [dispatch])

  // New Arrivals: Products marked as new or first set of products
  const newArrivals = useMemo(() => {
    const fresh = products.filter(p => p.isNew)
    return fresh.length >= 4 ? fresh.slice(0, 4) : products.slice(0, 4)
  }, [products])

  // Best Sellers: Highly rated or trending items
  const bestSellers = useMemo(() => {
    const popular = products.filter(p => p.isTrending || p.rating >= 4.8)
    return popular.length >= 4 ? popular.slice(0, 4) : [...products].reverse().slice(0, 4)
  }, [products])

  // Trending / Recommended: Curated selection with variety
  const trendingProducts = useMemo(() => {
    return products.slice(2, 6).length >= 4 ? products.slice(2, 6) : products.slice(0, 4)
  }, [products])


  const heroProduct = products.length > 0 ? products[0] : null

  return (
    <main className="stitch-main stitch-page-enter">
      {/* ==================== 1. STOREFRONT HERO ==================== */}
      <section className="storefront-hero-container">
        <div className="storefront-hero-grid">
          {/* Left Hero Content */}
          <div className="storefront-hero-content">
            <h1 className="storefront-hero-heading">
              Everyday gear, built to travel.
            </h1>

            <p className="storefront-hero-desc">
              Bags, luggage, audio and home goods, delivered across India.
            </p>

            <div className="storefront-hero-actions">
              <Link to="/shop" className="storefront-hero-btn-primary">
                <span>Shop now</span>
                <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>
                  arrow_forward
                </span>
              </Link>

              <Link to="/collections" className="storefront-hero-btn-secondary">
                <span>Explore collections</span>
              </Link>
            </div>
          </div>

          {/* Right Hero Visual Showcase */}
          <div className="storefront-hero-visual">
            <img
              src={
                heroProduct?.imageURL ||
                heroProduct?.image ||
                "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=80"
              }
              alt={heroProduct?.name || "Featured product"}
              className="storefront-hero-img"
            />
            {heroProduct && (
              <Link to={`/product/${heroProduct._id || heroProduct.id}`} className="storefront-hero-badge">
                <div className="storefront-hero-badge-name">{heroProduct.name}</div>
                <div className="storefront-hero-badge-meta">
                  ₹{Number(heroProduct.price || 0).toLocaleString("en-IN")}
                  {heroProduct.rating > 0 && <span>{heroProduct.rating} out of 5</span>}
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ==================== 2. SHOP BY CATEGORY ==================== */}
      <section className="storefront-section">
        <div className="storefront-section-header">
          <div>
            <h2 className="storefront-section-title">Shop by Category</h2>
            <p className="storefront-section-subtitle">Explore products curated for every part of your day.</p>
          </div>
          <Link to="/collections" className="storefront-view-all-link">
            <span>All collections</span>
            <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
          </Link>
        </div>

        <div className="storefront-category-grid">
          {CATEGORIES_SHOWCASE.map((cat) => {
            const count = products.filter(p => inCategory(p, cat.id)).length
            return (
              <Link key={cat.id} to={cat.link} className="storefront-category-card">
                <div className="storefront-category-img-wrap">
                  <img src={cat.image} alt="" className="storefront-category-img" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden" }} />
                </div>
                <div className="storefront-category-body">
                  <div>
                    <h3 className="storefront-category-name">{cat.name}</h3>
                    <span className="storefront-category-count">{count} {count === 1 ? "product" : "products"}</span>
                  </div>
                  <div className="storefront-category-arrow">
                    <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* ==================== 3. NEW ARRIVALS ==================== */}
      <section className="storefront-section">
        <div className="storefront-section-header">
          <div>
            <h2 className="storefront-section-title">New arrivals</h2>
            <p className="storefront-section-subtitle">Fresh additions to the ShopSphere technical collection.</p>
          </div>
          <Link to="/shop?sort=new" className="storefront-view-all-link">
            <span>View all</span>
            <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
          </Link>
        </div>

        {loading ? (
          <ProductSkeletonGrid count={4} />
        ) : (
          <div className="stitch-grid">
            {newArrivals.map((product, idx) => (
              <ProductCard key={product._id || product.id} product={product} index={idx} />
            ))}
          </div>
        )}
      </section>

      {/* ==================== 4. FEATURED EDITORIAL COLLECTION ==================== */}
      <section className="storefront-editorial-banner">
        <div className="storefront-editorial-content">
          <div className="storefront-editorial-eyebrow">
            The travel edit
          </div>
          <h2 className="storefront-editorial-title">
            Travel, Reimagined.
          </h2>
          <p className="storefront-editorial-desc">
            Aerospace Bayer polycarbonate hard-shells, whisper-silent Hinomoto 360° spinner wheels, and internal compression dividers engineered for high-mileage journeys across India and beyond.
          </p>
          <Link to="/shop?category=travel" className="storefront-editorial-btn">
            <span>Explore collection</span>
            <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
          </Link>
        </div>

        <div style={{ display: "none" }}>{/* visual overlay preserved via background */}</div>
      </section>

      {/* ==================== 5. BEST SELLERS ==================== */}
      <section className="storefront-section">
        <div className="storefront-section-header">
          <div>
            <h2 className="storefront-section-title">Best sellers</h2>
            <p className="storefront-section-subtitle">Customer favourites, chosen again and again.</p>
          </div>
          <Link to="/shop?sort=price-high" className="storefront-view-all-link">
            <span>View all</span>
            <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
          </Link>
        </div>

        {loading ? (
          <ProductSkeletonGrid count={4} />
        ) : (
          <div className="stitch-grid">
            {bestSellers.map((product, idx) => (
              <ProductCard key={product._id || product.id} product={product} index={idx} />
            ))}
          </div>
        )}
      </section>

      {/* ==================== 6. SHOPSPHERE PROMISE / TRUST SIGNALS ==================== */}
      <section className="storefront-trust-bar">
        <div className="storefront-trust-item">
          <div className="storefront-trust-icon">
            <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>local_shipping</span>
          </div>
          <div>
            <h3 className="storefront-trust-title">Free delivery over ₹999</h3>
            <p className="storefront-trust-desc">Smaller orders ship for a flat ₹99, anywhere in India.</p>
          </div>
        </div>

        <div className="storefront-trust-item">
          <div className="storefront-trust-icon">
            <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>verified_user</span>
          </div>
          <div>
            <h3 className="storefront-trust-title">Pay your way</h3>
            <p className="storefront-trust-desc">UPI, cards and net banking through Razorpay, or cash on delivery.</p>
          </div>
        </div>

        <div className="storefront-trust-item">
          <div className="storefront-trust-icon">
            <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>replay</span>
          </div>
          <div>
            <h3 className="storefront-trust-title">7-day returns</h3>
            <p className="storefront-trust-desc">Send back unused items within a week of delivery.</p>
          </div>
        </div>

        <div className="storefront-trust-item">
          <div className="storefront-trust-icon">
            <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>workspace_premium</span>
          </div>
          <div>
            <h3 className="storefront-trust-title">Warranty included</h3>
            <p className="storefront-trust-desc">Each product page lists its manufacturer warranty.</p>
          </div>
        </div>
      </section>

      {/* ==================== 7. TRENDING NOW ==================== */}
      <section className="storefront-section">
        <div className="storefront-section-header">
          <div>
            <h2 className="storefront-section-title">Trending now</h2>
            <p className="storefront-section-subtitle">Products worth discovering for your daily routine.</p>
          </div>
          <Link to="/shop" className="storefront-view-all-link">
            <span>Explore all</span>
            <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
          </Link>
        </div>

        {loading ? (
          <ProductSkeletonGrid count={4} />
        ) : (
          <div className="stitch-grid">
            {trendingProducts.map((product, idx) => (
              <ProductCard key={product._id || product.id} product={product} index={idx} />
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default Home
