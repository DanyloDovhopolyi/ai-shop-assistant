"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { ProductPreview } from "../model/filter-result";

/** Builds the action shown under a product card in the chat, e.g. a buy button. */
export type RenderProductAction = (product: ProductPreview) => ReactNode;

const ProductActionContext = createContext<RenderProductAction | undefined>(
  undefined,
);

/**
 * Lets the app give chat cards an action without the chat slice knowing what it
 * is: slices on one layer must not import each other, so the app layer wires them.
 */
export const ProductActionProvider = ProductActionContext.Provider;

export function useProductAction(): RenderProductAction | undefined {
  return useContext(ProductActionContext);
}
