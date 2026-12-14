"use client";

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";

export interface CartItem {
  description?: ReactNode;
  id: number;
  productId?: string;
  title: string;
  price: number;
  image: string;
  quantity: number;
}

interface CartContextType {
  cartItems: CartItem[];
  addToCart: (product: Omit<CartItem, "quantity">) => void;
  updateQuantity: (id: number, quantity: number) => void;
  removeFromCart: (id: number) => void;
  clearCart: () => void;
  getCartTotal: () => number;
  cartCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const { isSignedIn, isLoaded } = useUser();
  const hasSyncedServer = useRef(false);

  // Load cart from local storage on mount
  useEffect(() => {
    const savedCart = localStorage.getItem("cart");
    if (savedCart) {
      try {
        setCartItems(JSON.parse(savedCart));
      } catch (error) {
        console.error("Failed to parse cart from local storage", error);
      }
    }
    setIsInitialized(true);
  }, []);

  // Save cart to local storage whenever it changes
  useEffect(() => {
    if (isInitialized) {
      localStorage.setItem("cart", JSON.stringify(cartItems));
    }
  }, [cartItems, isInitialized]);

  // Sync cart with server when authenticated
  useEffect(() => {
    if (!isInitialized || !isLoaded) return;

    if (!isSignedIn) {
      hasSyncedServer.current = false;
      return;
    }

    if (hasSyncedServer.current) return;
    hasSyncedServer.current = true;

    const syncWithServer = async () => {
      try {
        if (cartItems.length > 0) {
          const res = await fetch("/api/cart", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: cartItems.map((item) => ({
                productId: item.productId,
                legacyId: item.id,
                quantity: item.quantity,
              })),
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.items)) {
              setCartItems(
                data.items.map((item: CartItem & { legacyId?: number; imagePath?: string }) => ({
                  id: item.legacyId ?? Number(item.id),
                  productId: item.productId,
                  title: item.title,
                  description: item.description,
                  price: item.price,
                  image: item.imagePath || item.image,
                  quantity: item.quantity,
                }))
              );
            }
          }
        } else {
          const res = await fetch("/api/cart");
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.items) && data.items.length > 0) {
              setCartItems(
                data.items.map((item: CartItem & { legacyId?: number; imagePath?: string }) => ({
                  id: item.legacyId ?? Number(item.id),
                  productId: item.productId,
                  title: item.title,
                  description: item.description,
                  price: item.price,
                  image: item.imagePath || item.image,
                  quantity: item.quantity,
                }))
              );
            }
          }
        }
      } catch (error) {
        console.error("Failed to sync cart with server:", error);
      }
    };

    syncWithServer();
  }, [isInitialized, isLoaded, isSignedIn, cartItems]);

  const addToCart = (product: Omit<CartItem, "quantity">) => {
    const existingItem = cartItems.find((item) => item.id === product.id);

    if (existingItem) {
      toast.success(`Updated quantity for ${product.title}`);
      setCartItems((prevItems) =>
        prevItems.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        )
      );
    } else {
      toast.success(`Added ${product.title} to cart`);
      setCartItems((prevItems) => [...prevItems, { ...product, quantity: 1 }]);
    }

    if (isSignedIn) {
      fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.productId,
          legacyId: product.id,
          quantity: 1,
        }),
      }).catch((err) => console.error("Server cart add failed:", err));
    }
  };

  const updateQuantity = (id: number, quantity: number) => {
    if (quantity < 1) {
      removeFromCart(id);
      return;
    }
    setCartItems((prevItems) =>
      prevItems.map((item) =>
        item.id === id ? { ...item, quantity } : item
      )
    );

    if (isSignedIn) {
      fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ legacyId: id, quantity }),
      }).catch((err) => console.error("Server cart update failed:", err));
    }
  };

  const removeFromCart = (id: number) => {
    const itemToRemove = cartItems.find((item) => item.id === id);
    if (itemToRemove) {
      toast.info(`Removed ${itemToRemove.title} from cart`);
    }
    setCartItems((prevItems) => prevItems.filter((item) => item.id !== id));

    if (isSignedIn) {
      fetch(`/api/cart?productId=${encodeURIComponent(String(id))}`, {
        method: "DELETE",
      }).catch((err) => console.error("Server cart remove failed:", err));
    }
  };

  const clearCart = () => {
    setCartItems([]);
    if (isSignedIn) {
      fetch("/api/cart", { method: "DELETE" }).catch((err) =>
        console.error("Server cart clear failed:", err)
      );
    }
  };

  const getCartTotal = () => {
    return cartItems.reduce((total, item) => total + item.price * item.quantity, 0);
  };

  const cartCount = cartItems.reduce((count, item) => count + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        getCartTotal,
        cartCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
