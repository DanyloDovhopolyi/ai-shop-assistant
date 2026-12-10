export {
  type ChatHandlerDeps,
  type ChatMessage,
  type ChatTools,
  createChatHandler,
} from "./api/chat-handler";
export type { Comparison, ComparedProduct } from "./model/comparison";
export type { FilterResult, ProductPreview } from "./model/filter-result";
export type { ProductMatcher, SearchResult } from "./model/search-result";
export { ChatPanel, type ChatPanelProps } from "./ui/chat-panel";
export {
  ProductActionProvider,
  type RenderProductAction,
} from "./ui/product-action";
