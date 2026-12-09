import React from "react"
import { useDispatch, useSelector } from "react-redux"
import { fetchProducts, selectProductsError } from "../../redux/slices/productSlice"

// Shown when the catalog request fails, instead of an empty "no products" state.
const ProductsError = () => {
  const dispatch = useDispatch()
  const error = useSelector(selectProductsError)
  if (!error) return null
  return (
    <div className="stitch-empty-cart" role="alert">
      <span className="material-symbols-outlined stitch-empty-icon">cloud_off</span>
      <h2 className="stitch-empty-title">The catalog didn't load</h2>
      <p className="stitch-empty-desc">{error}</p>
      <button type="button" className="stitch-checkout-btn" style={{ maxWidth: "200px" }} onClick={() => dispatch(fetchProducts())}>
        Try again
      </button>
    </div>
  )
}

export default ProductsError
