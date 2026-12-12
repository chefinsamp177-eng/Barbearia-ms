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
    { id: "corte-masculino", name: "Corte masculino", price: 25, duration_minutes: 30, category: "Serviços" },
    { id: "penteado", name: "Penteado", price: 20, duration_minutes: 30, category: "Serviços" },
    { id: "corte-penteado", name: "Corte + Penteado", price: 40, duration_minutes: 45, category: "Serviços" },
    { id: "barba", name: "Barba", price: 15, duration_minutes: 20, category: "Serviços" },
    { id: "bigode", name: "Bigode", price: 5, duration_minutes: 15, category: "Serviços" },
    { id: "sobrancelha", name: "Sobrancelha", price: 5, duration_minutes: 15, category: "Serviços" },
    { id: "corte-barba", name: "Corte + Barba", price: 35, duration_minutes: 45, category: "Serviços" },
    { id: "plano-4-cortes", name: "Plano mensal · 4 cortes", price: 130, duration_minutes: 30, category: "Planos mensais" },
    { id: "plano-4-cortes-penteados", name: "Plano mensal · 4 cortes + 2 penteados", price: 165, duration_minutes: 45, category: "Planos mensais" }
  ]
};
