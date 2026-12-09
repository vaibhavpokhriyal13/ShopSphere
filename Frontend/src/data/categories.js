// Single source of truth for storefront categories.
// The database has held both slugs ("home") and display names ("Home & Kitchen"),
// so every comparison goes through categoryId() instead of a raw string match.

export const CATEGORIES = [
  { id: "accessories", name: "Bags & Carry", aliases: ["accessories", "bags", "bags & carry"] },
  { id: "travel", name: "Luggage & Travel", aliases: ["travel", "luggage", "luggage & travel"] },
  { id: "electronics", name: "Audio & Tech", aliases: ["electronics", "audio", "audio & tech", "tech"] },
  { id: "home", name: "Living & Kitchen", aliases: ["home", "home & kitchen", "living", "living & kitchen"] },
  { id: "fashion", name: "Fashion & Wear", aliases: ["fashion", "fashion & wear", "apparel"] },
  { id: "fitness", name: "Fitness & Gear", aliases: ["fitness", "fitness & gear", "sports"] }
]

export const categoryId = (raw) => {
  const value = String(raw || "").trim().toLowerCase()
  if (!value) return ""
  const match = CATEGORIES.find((c) => c.id === value || c.aliases.includes(value))
  return match ? match.id : value
}

export const categoryName = (raw) => {
  const id = categoryId(raw)
  return CATEGORIES.find((c) => c.id === id)?.name || raw || ""
}

export const inCategory = (product, id) => categoryId(product?.category) === categoryId(id)
