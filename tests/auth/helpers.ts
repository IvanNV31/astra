import { expect, type Locator, type Page } from "@playwright/test";

// Ayudas compartidas por las pruebas de la UI.
export const greeting = (firstName: string) => new RegExp(`^(Buenos días|Buenas tardes|Buenas noches), ${firstName}$`);

export async function fillSignIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
}

const PRIMARY = ["Inicio", "Listas", "Calendario", "Descubrir", "Perfil"];
const COLLECTION = ["Favoritas", "Por ver"];
export const tabBar = (page: Page) => page.getByRole("navigation", { name: "Navegación principal", exact: true });

/** Navega como una persona: barra principal o accesos de Tus listas. */
export async function navigate(page: Page, label: string) {
  if (PRIMARY.includes(label)) {
    await tabBar(page).getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(".astra-page-content")).toHaveAttribute("data-view", label.toLocaleLowerCase("es"));
    return;
  }
  if (label === "Viendo") {
    // Como en Astra original, «Viendo» se abre desde el calendario, no desde Tus listas.
    await tabBar(page).getByRole("button", { name: "Calendario", exact: true }).click();
    await page.getByRole("button", { name: /^Viendo ahora/ }).click();
    return;
  }
  if (!COLLECTION.includes(label)) throw new Error(`Unknown destination ${label}`);
  await tabBar(page).getByRole("button", { name: "Listas", exact: true }).click();
  await page.getByRole("navigation", { name: "Listas de la colección", exact: true }).getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

export async function logout(page: Page) {
  await navigate(page, "Perfil");
  await page.getByRole("button", { name: "Opciones", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeAttached();
}

/** Puntúa con la fila de estrellas: un toque en la posición de la nota. */
export async function pickStars(slider: Locator, value: number) {
  const box = await slider.boundingBox();
  if (!box) throw new Error("Star row is not visible");
  await slider.click({ position: { x: Math.max(1, box.width * value / 5 - 2), y: box.height / 2 } });
}

/**
 * Cambia Por ver desde la ficha. Si la cuenta tiene listas, vive en el selector de listas
 * (primera fila «Por ver»); si no, es el marcador directo.
 */
export async function watchlistControl(page: Page): Promise<{ control: Locator; close(): Promise<void> }> {
  const picker = page.getByRole("button", { name: "Guardar en tus listas", exact: true });
  if (await picker.isVisible()) {
    await picker.click();
    const control = page.getByRole("checkbox", { name: "Por ver", exact: true });
    return { control, close: () => page.getByRole("button", { name: "Cerrar", exact: true }).click() };
  }
  return { control: page.getByRole("button", { name: /^(Añadir a|Quitar de) Por ver$/ }), close: async () => {} };
}

export async function expectWatchlist(control: Locator, on: boolean) {
  const role = await control.getAttribute("role");
  await expect(control).toHaveAttribute(role === "checkbox" ? "aria-checked" : "aria-pressed", String(on));
}
