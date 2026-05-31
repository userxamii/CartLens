/**
 * Module-level store for the current shopping session.
 * Lives in memory for the duration of the app session.
 * Budget is set once on the budget screen and persists
 * across all navigation (history, camera, etc.)
 */

export interface CartItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  price: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
}

let _budget = '';
let _displayName = '';
let _cartItems: CartItem[] = [];
let _chatMessages: ChatMessage[] = [
  { id: '0', role: 'ai', text: "Hey! I'm your CartLens assistant. Ask me about your cart, budget, or spending habits." },
];

export const sessionStore = {
  getBudget: () => _budget,
  setBudget: (v: string) => { _budget = v; },
  clearBudget: () => { _budget = ''; },

  getDisplayName: () => _displayName,
  setDisplayName: (v: string) => { _displayName = v; },

  getCartItems: () => _cartItems,
  setCartItems: (items: CartItem[]) => { _cartItems = items; },
  clearCartItems: () => { _cartItems = []; },

  getChatMessages: () => _chatMessages,
  setChatMessages: (msgs: ChatMessage[]) => { _chatMessages = msgs; },
  clearChatMessages: () => {
    _chatMessages = [
      { id: '0', role: 'ai', text: "Hey! I'm your CartLens assistant. Ask me about your cart, budget, or spending habits." },
    ];
  },
};