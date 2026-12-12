(() => {
  const config = window.BARBEARIA_CONFIG;
  const setupNotice = document.querySelector("#setup-notice");
  const loginPanel = document.querySelector("#admin-login");
  const dashboard = document.querySelector("#admin-dashboard");
  const loginFeedback = document.querySelector("#login-feedback");
  const dashboardFeedback = document.querySelector("#dashboard-feedback");
  const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  document.querySelector("#current-year").textContent = new Date().getFullYear();

  if (!config.supabaseUrl || !config.supabaseAnonKey || !window.supabase) {
    loginPanel.hidden = true;
    setupNotice.hidden = false;
    return;
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  const message = (element, text, isError = false) => {
    element.textContent = text;
    element.classList.toggle("error", isError);
  };
  const formatDate = (date) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
  };
  const formatPrice = (price) => Number(price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  async function authorizeUser() {
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) {
      loginPanel.hidden = false;
      dashboard.hidden = true;
      return;
    }
    const { data, error: roleError } = await client.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (roleError || !data) {
      await client.auth.signOut();
      loginPanel.hidden = false;
      dashboard.hidden = true;
      message(loginFeedback, "Esta conta não tem acesso de administrador.", true);
      return;
    }
    loginPanel.hidden = true;
    dashboard.hidden = false;
    await Promise.all([loadAppointments(), loadServices(), loadHours(), loadBlockedSlots()]);
  }

  async function loadAppointments() {
    const container = document.querySelector("#appointments-list");
    const today = new Date();
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const { data, error } = await client.from("appointments")
      .select("id,customer_name,phone,appointment_date,starts_at,duration_minutes,notes,status,services(name,price)")
      .gte("appointment_date", localDate)
      .order("appointment_date").order("starts_at");
    if (error) {
      message(dashboardFeedback, `Não foi possível carregar os agendamentos: ${error.message}`, true);
      return;
    }
    container.innerHTML = "";
    if (!data.length) {
      container.innerHTML = '<p class="empty-state">Nenhum atendimento futuro cadastrado.</p>';
      return;
    }
    data.forEach((appointment) => {
      const card = document.createElement("article");
      card.className = "appointment-card";
      const date = formatDate(appointment.appointment_date);
      const status = appointment.status === "requested" ? "Aguardando" : appointment.status === "confirmed" ? "Confirmado" : "Cancelado";
      card.innerHTML = `<div class="appointment-top"><div><strong></strong><p class="appointment-details"></p></div><span class="status-pill ${appointment.status === "cancelled" ? "cancelled" : ""}">${status}</span></div><p class="appointment-notes"></p><div class="appointment-actions"></div>`;
      card.querySelector("strong").textContent = appointment.customer_name;
      card.querySelector(".appointment-details").textContent =
        `${date} · ${appointment.starts_at.slice(0, 5)} · ${appointment.services?.name || "Serviço"} · ${appointment.phone}`;
      card.querySelector(".appointment-notes").textContent = appointment.notes ? `Observações: ${appointment.notes}` : "";
      const actions = card.querySelector(".appointment-actions");
      if (appointment.status === "requested") {
        actions.append(makeAction("Confirmar", () => updateAppointment(appointment.id, "confirmed")));
      }
      if (appointment.status !== "cancelled") {
        actions.append(makeAction("Cancelar", () => updateAppointment(appointment.id, "cancelled"), true));
      }
      container.append(card);
    });
  }

  function makeAction(label, action, danger = false) {
    const button = document.createElement("button");
    button.className = `small-action${danger ? " danger" : ""}`;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  async function updateAppointment(id, status) {
    const { error } = await client.from("appointments").update({ status }).eq("id", id);
    if (error) message(dashboardFeedback, `Não foi possível atualizar o agendamento: ${error.message}`, true);
    else {
      message(dashboardFeedback, "Agendamento atualizado.");
      await Promise.all([loadAppointments(), loadBlockedSlots()]);
    }
  }

  async function loadServices() {
    const { data, error } = await client.from("services").select("id,name,price,duration_minutes,active,sort_order").order("sort_order");
    if (error) {
      message(dashboardFeedback, `Não foi possível carregar os serviços: ${error.message}`, true);
      return;
    }
    const container = document.querySelector("#services-list");
    container.innerHTML = "";
    data.forEach((service) => {
      const row = document.createElement("div");
      row.className = "manage-row";
      row.innerHTML = `<form class="service-edit"><input name="name" aria-label="Nome do serviço"><input name="price" type="number" min="0" step="0.01" aria-label="Preço"><input name="duration" type="number" min="5" max="480" step="5" aria-label="Duração em minutos"><button class="small-action" type="submit">Salvar</button><label class="checkbox-label"><input name="active" type="checkbox"> Ativo</label></form>`;
      const edit = row.querySelector("form");
      edit.elements.name.value = service.name;
      edit.elements.price.value = service.price;
      edit.elements.duration.value = service.duration_minutes;
      edit.elements.active.checked = service.active;
      edit.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { error: saveError } = await client.from("services").update({
          name: edit.elements.name.value.trim(),
          price: Number(edit.elements.price.value),
          duration_minutes: Number(edit.elements.duration.value),
          active: edit.elements.active.checked
        }).eq("id", service.id);
        if (saveError) message(dashboardFeedback, `Não foi possível salvar o serviço: ${saveError.message}`, true);
        else message(dashboardFeedback, "Serviço atualizado.");
      });
      container.append(row);
    });
  }

  async function loadHours() {
    const { data, error } = await client.from("business_hours").select("*").order("weekday");
    if (error) {
      message(dashboardFeedback, `Não foi possível carregar os horários: ${error.message}`, true);
      return;
    }
    const hoursByDay = new Map(data.map((hours) => [hours.weekday, hours]));
    const form = document.querySelector("#hours-form");
    form.innerHTML = "";
    weekdays.forEach((weekday, index) => {
      const hours = hoursByDay.get(index) || { is_open: false, opening_time: "09:00:00", closing_time: "18:00:00", slot_interval_minutes: 30 };
      const row = document.createElement("div");
      row.className = "hours-row";
      row.dataset.weekday = String(index);
      row.innerHTML = `<span>${weekday}</span><input type="checkbox" aria-label="${weekday} aberto"><input type="time" aria-label="Abertura ${weekday}"><input type="time" aria-label="Fechamento ${weekday}"><input type="number" min="5" max="240" step="5" aria-label="Intervalo em minutos">`;
      row.querySelector('[type="checkbox"]').checked = hours.is_open;
      row.querySelectorAll('input[type="time"]')[0].value = hours.opening_time.slice(0, 5);
      row.querySelectorAll('input[type="time"]')[1].value = hours.closing_time.slice(0, 5);
      row.querySelector('input[type="number"]').value = hours.slot_interval_minutes;
      form.append(row);
    });
  }

  async function saveHours() {
    const rows = [...document.querySelectorAll(".hours-row")];
    const updates = rows.map((row) => {
      const inputs = row.querySelectorAll("input");
      return {
        weekday: Number(row.dataset.weekday),
        is_open: inputs[0].checked,
        opening_time: inputs[1].value,
        closing_time: inputs[2].value,
        slot_interval_minutes: Number(inputs[3].value)
      };
    });
    const invalid = updates.find((hours) => hours.is_open && (!hours.opening_time || !hours.closing_time || hours.closing_time <= hours.opening_time || hours.slot_interval_minutes < 5));
    if (invalid) {
      message(dashboardFeedback, "Revise os dias abertos: horários e intervalos precisam ser válidos.", true);
      return;
    }
    const { error } = await client.from("business_hours").upsert(updates, { onConflict: "weekday" });
    if (error) message(dashboardFeedback, `Não foi possível salvar os horários: ${error.message}`, true);
    else message(dashboardFeedback, "Horários de atendimento atualizados.");
  }

  async function loadBlockedSlots() {
    const container = document.querySelector("#blocked-list");
    const today = new Date();
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const { data, error } = await client.from("blocked_slots").select("*").gte("appointment_date", localDate).order("appointment_date").order("starts_at");
    if (error) {
      message(dashboardFeedback, `Não foi possível carregar os bloqueios: ${error.message}`, true);
      return;
    }
    container.innerHTML = "";
    data.forEach((slot) => {
      const row = document.createElement("div");
      row.className = "manage-row";
      row.innerHTML = "<div><strong></strong><p></p></div>";
      row.querySelector("strong").textContent = `${formatDate(slot.appointment_date)} · ${slot.starts_at.slice(0, 5)}–${slot.ends_at.slice(0, 5)}`;
      row.querySelector("p").textContent = slot.reason || "Horário bloqueado";
      row.append(makeAction("Liberar", async () => {
        const { error: deleteError } = await client.from("blocked_slots").delete().eq("id", slot.id);
        if (deleteError) message(dashboardFeedback, `Não foi possível liberar o horário: ${deleteError.message}`, true);
        else {
          message(dashboardFeedback, "Horário liberado.");
          await loadBlockedSlots();
        }
      }, true));
      container.append(row);
    });
  }

  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    message(loginFeedback, "Verificando acesso…");
    const { error } = await client.auth.signInWithPassword({
      email: form.elements.email.value,
      password: form.elements.password.value
    });
    if (error) {
      message(loginFeedback, `Não foi possível entrar: ${error.message}`, true);
      return;
    }
    await authorizeUser();
  });
  document.querySelector("#logout-button").addEventListener("click", async () => {
    await client.auth.signOut();
    dashboard.hidden = true;
    loginPanel.hidden = false;
  });
  document.querySelector("#service-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { error } = await client.from("services").insert({
      name: form.elements.name.value.trim(),
      category: form.elements.category.value.trim(),
      price: Number(form.elements.price.value),
      duration_minutes: Number(form.elements.duration.value),
      sort_order: Number(form.elements.sort_order.value),
      active: form.elements.active.checked
    });
    if (error) message(dashboardFeedback, `Não foi possível adicionar o serviço: ${error.message}`, true);
    else {
      form.reset();
      form.elements.category.value = "Serviços";
      form.elements.sort_order.value = "10";
      form.elements.active.checked = true;
      message(dashboardFeedback, "Serviço adicionado.");
      await loadServices();
    }
  });
  document.querySelector("#save-hours").addEventListener("click", saveHours);
  document.querySelector("#block-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.elements.end.value <= form.elements.start.value) {
      message(dashboardFeedback, "O horário final precisa ser depois do horário inicial.", true);
      return;
    }
    const { error } = await client.from("blocked_slots").insert({
      appointment_date: form.elements.date.value,
      starts_at: form.elements.start.value,
      ends_at: form.elements.end.value,
      reason: form.elements.reason.value.trim(),
      created_by: (await client.auth.getUser()).data.user.id
    });
    if (error) message(dashboardFeedback, `Não foi possível bloquear o horário: ${error.message}`, true);
    else {
      form.reset();
      message(dashboardFeedback, "Horário bloqueado.");
      await loadBlockedSlots();
    }
  });
  document.querySelectorAll("[data-refresh]").forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.refresh === "appointments") loadAppointments();
  }));
  authorizeUser();
})();
