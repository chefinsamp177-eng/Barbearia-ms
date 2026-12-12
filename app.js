(() => {
  const config = window.BARBEARIA_CONFIG;
  const hasSupabaseConfig = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  const supabase = hasSupabaseConfig && window.supabase
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
    : null;
  const form = document.querySelector("#booking-form");
  const serviceSelect = document.querySelector("#booking-service");
  const dateInput = document.querySelector("#booking-date");
  const timeSelect = document.querySelector("#booking-time");
  const feedback = document.querySelector("#booking-feedback");
  let services = config.fallbackServices;
  let serviceFetchFailed = false;

  const formatPrice = (price) => Number(price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const todayLocal = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };
  const setFeedback = (message, isError = false) => {
    feedback.textContent = message;
    feedback.classList.toggle("error", isError);
  };
  const whatsappUrl = (message) => `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(message)}`;
  const formatDate = (date) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
  };
  const serviceById = (id) => services.find((service) => String(service.id) === String(id));

  function renderServices() {
    const list = document.querySelector("#service-list");
    const groups = new Map();
    services.forEach((service) => {
      const category = service.category || "Serviços";
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(service);
    });
    list.innerHTML = "";
    groups.forEach((items, category) => items.forEach((service) => {
      const card = document.createElement("article");
      card.className = "service-card";
      card.innerHTML = `<span class="service-category">${category}</span><h3></h3><div class="service-bottom"><span>⏱ ${Number(service.duration_minutes) || 30} min</span><strong>${formatPrice(service.price)}</strong></div>`;
      card.querySelector("h3").textContent = service.name;
      list.append(card);
    }));
    serviceSelect.innerHTML = '<option value="">Escolha um serviço</option>';
    services.forEach((service) => {
      const option = document.createElement("option");
      option.value = service.id;
      option.textContent = `${service.name} — ${formatPrice(service.price)}`;
      serviceSelect.append(option);
    });
  }

  async function loadServices() {
    if (supabase) {
      const { data, error } = await supabase.from("services").select("id,name,price,duration_minutes,category").eq("active", true).order("sort_order");
      if (error) {
        console.error("Não foi possível carregar os serviços do Supabase:", error.message);
        serviceFetchFailed = true;
        services = [];
      } else {
        services = data;
      }
    }
    renderServices();
    if (serviceFetchFailed) {
      setFeedback("Não foi possível conectar aos serviços. Tente novamente mais tarde ou fale com a barbearia pelo WhatsApp.", true);
    } else if (supabase && !services.length) {
      setFeedback("Nenhum serviço está disponível para agendamento no momento.");
    }
  }

  function fallbackSlots(date, service) {
    const [year, month, day] = date.split("-").map(Number);
    const schedule = config.fallbackSchedule[new Date(year, month - 1, day).getDay()];
    if (!schedule) return [];
    const [openHour, openMinute] = schedule.open.split(":").map(Number);
    const [closeHour, closeMinute] = schedule.close.split(":").map(Number);
    const open = openHour * 60 + openMinute;
    const close = closeHour * 60 + closeMinute;
    const interval = Math.max(15, Number(schedule.interval) || 30);
    const duration = Number(service.duration_minutes) || 30;
    const now = new Date();
    const selectedDay = new Date(year, month - 1, day);
    const isToday = selectedDay.getFullYear() === now.getFullYear() && selectedDay.getMonth() === now.getMonth() && selectedDay.getDate() === now.getDate();
    const currentMinute = now.getHours() * 60 + now.getMinutes();
    const options = [];
    for (let minute = open; minute + duration <= close; minute += interval) {
      if (!isToday || minute > currentMinute) {
        options.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
      }
    }
    return options;
  }

  async function refreshSlots() {
    const selectedService = serviceById(serviceSelect.value);
    timeSelect.innerHTML = '<option value="">Nenhum horário disponível</option>';
    timeSelect.disabled = true;
    if (serviceFetchFailed) return;
    if (!selectedService || !dateInput.value) return;
    let slots;
    if (supabase && !serviceFetchFailed && !String(selectedService.id).startsWith("plano-")) {
      const { data, error } = await supabase.rpc("get_available_slots", {
        p_date: dateInput.value,
        p_service_id: selectedService.id
      });
      if (error) {
        console.error("Não foi possível consultar os horários:", error.message);
        setFeedback("Não foi possível consultar a disponibilidade agora. Tente novamente ou fale pelo WhatsApp.", true);
        return;
      }
      slots = (data || []).map((row) => row.slot_time.slice(0, 5));
    } else {
      slots = fallbackSlots(dateInput.value, selectedService);
    }
    timeSelect.innerHTML = slots.length
      ? '<option value="">Selecione um horário</option>'
      : '<option value="">Sem horários disponíveis nesta data</option>';
    slots.forEach((time) => {
      const option = document.createElement("option");
      option.value = time;
      option.textContent = time;
      timeSelect.append(option);
    });
    timeSelect.disabled = !slots.length;
    if (!supabase || serviceFetchFailed) {
      setFeedback("Disponibilidade provisória: o horário será confirmado pela barbearia no WhatsApp.");
    } else {
      setFeedback("");
    }
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const fields = new FormData(form);
    const selectedService = serviceById(fields.get("service"));
    if (!selectedService) {
      setFeedback("Selecione um serviço válido.", true);
      return;
    }
    if (supabase && serviceFetchFailed) {
      setFeedback("Não foi possível verificar os serviços e horários. Tente novamente mais tarde.", true);
      return;
    }
    const booking = {
      name: String(fields.get("name")).trim(),
      phone: String(fields.get("phone")).trim(),
      service: selectedService.name,
      date: String(fields.get("date")),
      time: String(fields.get("time")),
      notes: String(fields.get("notes")).trim() || "Nenhuma"
    };
    if (!booking.name || !booking.phone || !booking.date || !booking.time) {
      setFeedback("Preencha todos os campos obrigatórios.", true);
      return;
    }
    const message = [
      "Olá! Gostaria de realizar um agendamento na Barbearia M.S.",
      "",
      `Nome: ${booking.name}`,
      `Telefone: ${booking.phone}`,
      `Serviço: ${booking.service}`,
      `Data: ${formatDate(booking.date)}`,
      `Horário: ${booking.time}`,
      `Observações: ${booking.notes}`,
      "",
      "Aguardo a confirmação do meu horário!"
    ].join("\n");
    const whatsappWindow = window.open("about:blank", "_blank");
    if (whatsappWindow) whatsappWindow.opener = null;
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setFeedback(supabase && !serviceFetchFailed ? "Verificando disponibilidade e registrando seu pedido…" : "Abrindo o WhatsApp…");
    try {
      if (supabase && !serviceFetchFailed) {
        const { error } = await supabase.rpc("create_booking", {
          p_customer_name: booking.name,
          p_phone: booking.phone,
          p_service_id: selectedService.id,
          p_appointment_date: booking.date,
          p_starts_at: booking.time,
          p_notes: booking.notes === "Nenhuma" ? "" : booking.notes
        });
        if (error) throw error;
      }
      const url = whatsappUrl(message);
      if (whatsappWindow) whatsappWindow.location.href = url;
      else window.location.href = url;
      setFeedback(supabase && !serviceFetchFailed
        ? "Pedido registrado. Envie a mensagem no WhatsApp para concluir o contato."
        : "Envie a mensagem no WhatsApp. A disponibilidade será confirmada pela barbearia.");
      form.reset();
      dateInput.min = todayLocal();
      timeSelect.innerHTML = '<option value="">Escolha a data primeiro</option>';
      timeSelect.disabled = true;
    } catch (error) {
      if (whatsappWindow) whatsappWindow.close();
      console.error("Não foi possível registrar o agendamento:", error.message);
      setFeedback(error.message?.includes("HORARIO_INDISPONIVEL")
        ? "Esse horário acabou de ser reservado. Escolha outro horário."
        : "Não foi possível reservar esse horário. Tente novamente ou fale com a barbearia pelo WhatsApp.", true);
      await refreshSlots();
    } finally {
      submitButton.disabled = false;
    }
  }

  document.querySelector(".menu-toggle").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const nav = document.querySelector("#main-nav");
    const open = nav.classList.toggle("open");
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  });
  document.querySelectorAll("#main-nav a").forEach((link) => link.addEventListener("click", () => {
    document.querySelector("#main-nav").classList.remove("open");
    document.querySelector(".menu-toggle").setAttribute("aria-expanded", "false");
  }));
  [serviceSelect, dateInput].forEach((input) => input.addEventListener("change", refreshSlots));
  form.addEventListener("submit", submitBooking);
  dateInput.min = todayLocal();
  document.querySelector("#current-year").textContent = new Date().getFullYear();
  document.querySelector("#location-link").href = config.mapsUrl;
  document.querySelector("#business-address").textContent = config.address || "Endereço e horários: consulte pelo WhatsApp.";
  document.querySelectorAll("#location-whatsapp, #whatsapp-float").forEach((link) => {
    link.href = `https://wa.me/${config.whatsappNumber}`;
  });
  loadServices();
  if (!supabase) {
    setFeedback("Agendamento inicial pelo WhatsApp. Configure o Supabase para reservar horários e ativar a área administrativa.");
  }
})();
