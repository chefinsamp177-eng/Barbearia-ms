// Public configuration for the static site. Replace the Supabase placeholders
// after creating a project; never put the service-role key in this file.
window.BARBEARIA_CONFIG = {
  whatsappNumber: "5511927919421",
  supabaseUrl: "",
  supabaseAnonKey: "",
  address: "Rua Aurora Lívida, Adega do Iago",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Rua+Aurora+L%C3%ADvida%2C+Adega+do+Iago",
  fallbackSchedule: {
    // Sunday=0 ... Saturday=6. Adjust these provisional hours before publishing.
    1: { open: "09:00", close: "19:00", interval: 30 },
    2: { open: "09:00", close: "19:00", interval: 30 },
    3: { open: "09:00", close: "19:00", interval: 30 },
    4: { open: "09:00", close: "19:00", interval: 30 },
    5: { open: "09:00", close: "19:00", interval: 30 },
    6: { open: "09:00", close: "17:00", interval: 30 }
  },
  fallbackServices: [
    { id: "corte", name: "Corte", price: 35, duration_minutes: 30, category: "Serviços" },
    { id: "corte-penteado", name: "Corte com penteado", price: 65, duration_minutes: 60, category: "Serviços" },
    { id: "corte-sobrancelha-bigode", name: "Corte + sobrancelha + bigode", price: 45, duration_minutes: 45, category: "Serviços" },
    { id: "sobrancelha-bigode", name: "Sobrancelha + bigode", price: 10, duration_minutes: 15, category: "Serviços" },
    { id: "barba", name: "Barba", price: 25, duration_minutes: 30, category: "Serviços" },
    { id: "progressiva", name: "Progressiva", price: 75, duration_minutes: 90, category: "Serviços" },
    { id: "plano-4-cortes", name: "Plano com 4 cortes", price: 130, duration_minutes: 30, category: "Planos mensais" },
    { id: "plano-4-cortes-penteados", name: "Plano com 4 cortes + 2 penteados", price: 165, duration_minutes: 45, category: "Planos mensais" }
  ]
};
