//------------------------------------------------------------------------------
// title: NestedDropdown
// desc:  Multi-level nested dropdown menu widget
//
// author: terry feng
// date:   January 2024
//------------------------------------------------------------------------------

let currentNestedDropdown: NestedDropdown | null = null;

/**
 * Nested Dropdown Class
 * @class Dropdown
 * @param {HTMLDivElement} container - The container div
 * @param {HTMLButtonElement} button - The button element
 * @param {HTMLDivElement} dropdown - The dropdown div
 * @param {boolean} open - Whether the dropdown is open or not
 */
export default class NestedDropdown {
    public container: HTMLLIElement;
    public button: HTMLButtonElement;
    public dropdown: HTMLDivElement;

    private open: boolean = false;

    /**
     * Turn a dropdown element into a nested dropdown
     * Add event listeners for opening nested dropdown
     * @param container
     * @param button
     * @param dropdown
     */
    constructor(
        container: HTMLLIElement,
        button: HTMLButtonElement,
        dropdown: HTMLDivElement
    ) {
        this.container = container;
        this.button = button;
        this.dropdown = dropdown;

        // Click interactions for dropdown
        this.button.addEventListener("click", (event: MouseEvent) => {
            event?.stopPropagation();
            if (currentNestedDropdown && currentNestedDropdown !== this) {
                currentNestedDropdown.close();
            }
            this.toggle();

            currentNestedDropdown = this;
        });

        // If click outside of dropdown, close it
        document.addEventListener("click", (event: MouseEvent) => {
            if (
                !this.button.contains(event.target as Node) &&
                !this.container.contains(event.target as Node)
            ) {
                this.close();
            }
        });

        // Close dropdown when focus leaves the container
        this.container.addEventListener("focusout", (event: FocusEvent) => {
            if (
                event.relatedTarget &&
                !this.container.contains(event.relatedTarget as Node)
            ) {
                this.close();
            }
        });

        // Close dropdown when a menu item is clicked
        this.dropdown.addEventListener("click", (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const item = target.closest("button, a");
            if (item && !item.classList.contains("nestedDropdownButton")) {
                this.close();
            }
        });

        // Close on Escape
        this.container.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                this.close();
                this.button.focus();
            }
        });

        // Initial accessibility state
        this.button.setAttribute("aria-expanded", "false");
        this.button.setAttribute("aria-haspopup", "true");

        // Hover interactions for dropdown
        // if is touch device, don't add hover event
        if ("ontouchstart" in window) return;
        this.container.addEventListener("mouseenter", (event: MouseEvent) => {
            event?.stopPropagation();
            this.toggle();
        });
        this.container.addEventListener("mouseleave", (event: MouseEvent) => {
            event?.stopPropagation();
            this.close();
        });
    }

    static createNewNestedDropdown(
        parentUlContainer: HTMLUListElement,
        id: string,
        name: string
    ): HTMLUListElement {
        // HTML for nested dropdown
        /*
        <li id="hidExamplesContainer" class="relative">
            <button id="hidExamplesButton" type="button" class="dropdownItem nestedDropdownButton">
                HID
                <svg class="w-2.5 h-2.5 ml-3 rtl:rotate-180" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 6 10">
                    <path stroke="currentColor" stroke-linecap="" stroke-linejoin="round" stroke-width="1.5" d="m1 9 4-4-4-4"/>
                </svg>
            </button>
            <div id="hidExamplesDropdown" class="nestedDropdown w-36 hidden">
                <ul class="py-2 text-base text-gray-700 dark:text-gray-200">
                </ul>
            </div>
        </li>
        */
        const li = document.createElement("li");
        li.id = id + "Container";
        li.classList.add("relative");
        li.setAttribute("role", "none");
        const button = document.createElement("button");
        button.id = id + "Button";
        button.type = "button";
        button.setAttribute("role", "menuitem");
        button.classList.add("dropdownItem", "nestedDropdownButton");
        button.innerText = name;
        button.innerHTML += `<svg class="w-2.5 h-2.5 ml-3 rtl:rotate-180" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 6 10"> <path stroke="currentColor" stroke-linecap="" stroke-linejoin="round" stroke-width="1.5" d="m1 9 4-4-4-4"/> </svg>`;
        const div = document.createElement("div");
        div.id = id + "Dropdown";
        div.classList.add("nestedDropdown", "w-48", "hidden");
        const ul = document.createElement("ul");
        ul.setAttribute("role", "menu");
        ul.setAttribute("aria-labelledby", button.id);
        ul.classList.add(
            "py-2",
            "text-base",
            "text-gray-700",
            "dark:text-gray-200"
        );
        div.appendChild(ul);
        li.appendChild(button);
        li.appendChild(div);
        parentUlContainer.appendChild(li);

        new NestedDropdown(li, button, div);

        // Return nested dropdown ul to populate
        return ul;
    }

    toggle() {
        if (this.open) {
            this.close();
            this.open = false;
            return;
        }
        // set focus to file button
        this.button.focus();
        this.open = true;
        this.button.setAttribute("aria-expanded", "true");
        this.dropdown.classList.remove("hidden");
    }

    close() {
        if (!this.open) return;
        this.open = false;
        this.button.setAttribute("aria-expanded", "false");
        this.dropdown.classList.add("hidden");
    }
}
