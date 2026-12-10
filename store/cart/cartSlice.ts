import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import { CartItem } from '@/types/checkout.types'

interface CartState {
  items: CartItem[]
  revision: number | null
  generation: number
}

const initialState: CartState = {
  items: [],
  revision: null,
  generation: 0,
}

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    setCartItems: (state, action: PayloadAction<CartItem[]>) => {
      state.items = action.payload
      state.revision = null
      state.generation += 1
    },
    setCartSnapshot: (state, action: PayloadAction<{ items: CartItem[]; revision: number }>) => {
      state.items = action.payload.items
      state.revision = action.payload.revision
    },
    removeFromCart: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter((item) => item.id !== action.payload)
    },
    updateQuantity: (state, action: PayloadAction<{ id: string; quantity: number }>) => {
      const item = state.items.find((item) => item.id === action.payload.id)
      if (!item) {
        return
      }
      if (action.payload.quantity <= 0) {
        state.items = state.items.filter((i) => i.id !== action.payload.id)
      } else {
        item.quantity = action.payload.quantity
      }
    },
  },
})

export const { setCartItems, setCartSnapshot, removeFromCart, updateQuantity } = cartSlice.actions

export default cartSlice.reducer
