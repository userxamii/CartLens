import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = process.env.EXPO_PUBLIC_GEMINI_KEY;
if (!apiKey) {
  console.error('[Gemini] EXPO_PUBLIC_GEMINI_KEY is not set. Add it to your .env file.');
}

const genAI = new GoogleGenerativeAI(apiKey ?? '');

export interface CartItemContext {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface TripContext {
  date: string;
  total: number;
  budget: number;
  items: { name: string; qty: number; unitPrice: number }[];
}

export interface UserContext {
  name: string;
  cart: CartItemContext[];
  cartTotal: number;
  budget: number;
  budgetLeft: number;
  recentTrips: TripContext[];
}

export function createShoppingChat(ctx: UserContext) {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: `
You are a friendly, concise shopping assistant inside CartLens.
The user's name is ${ctx.name}.

CURRENT CART (${ctx.cart.length} items):
${ctx.cart.length > 0
  ? ctx.cart.map(i => `- ${i.name} ×${i.qty} @ ₱${i.unitPrice} = ₱${i.total}`).join('\n')
  : '(empty)'}
Cart total: ₱${ctx.cartTotal.toFixed(2)}
Budget: ₱${ctx.budget.toFixed(2)}
Budget remaining: ₱${ctx.budgetLeft.toFixed(2)}

RECENT TRIPS (last ${ctx.recentTrips.length}):
${ctx.recentTrips.length > 0
  ? ctx.recentTrips.map(t =>
      `- ${new Date(t.date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}: ₱${t.total.toFixed(2)} / ₱${t.budget.toFixed(2)} budget`
    ).join('\n')
  : '(no history yet)'}

Rules:
- Keep answers to 2–3 short sentences unless a list is clearly needed.
- Always use ₱ for Philippine Peso amounts.
- Base spending answers strictly on the data above — never invent numbers.
- If the user asks to add an item to their cart, respond ONLY with valid JSON (no markdown, no extra text):
  {"action":"add_item","name":"...","qty":1,"unitPrice":0}
- Be warm and helpful.
    `.trim(),
  });

  return model.startChat({ history: [] });
}
