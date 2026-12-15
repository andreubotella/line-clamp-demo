const defaultDemoContent = document.getElementById("default-demo-content");

// Light DOM contents:
// <interactive-demo>
//   <div class="styles">
//     <ul>
//       <li> <!-- might have class="unsupported" -->
//         <input type="checkbox">
//         <span class="property">(property name)</span>:
//         <input type="text">
//       </li>
//     </ul>
//     <button>Reset</button>
//   </div>
//   <div class="demoContainer">
//     <div> <!-- this div will have the styles -->
//       (content populated from default-demo-content, or from the content of
//       the interactive-demo element)
//     </div>
//   </div>
// </interactive-demo>
class InteractiveDemo extends HTMLElement {
  connectedCallback() {
    try {
      const properties = parseProperties(this.getAttribute("properties"));

      const demoDiv = document.createElement("div");
      if (this.innerHTML.trim()) {
        while (this.firstChild) {
          demoDiv.appendChild(this.firstChild);
        }
      } else {
        demoDiv.appendChild(defaultDemoContent.content.cloneNode(true));
      }

      const stylesDiv = document.createElement("div");
      stylesDiv.className = "styles";
      this.appendChild(stylesDiv);

      const resetBtn = document.createElement("button");
      resetBtn.className = "reset";
      resetBtn.textContent = "Reset";
      resetBtn.addEventListener("click", () => {
        for (const handler of propHandlers) {
          handler.reset();
        }
      });

      const propHandlers = [];
      let updateRequested = false;
      function onUpdate() {
        if (!updateRequested) {
          updateRequested = true;
          requestAnimationFrame(() => {
            updateRequested = false;
            resetBtn.disabled = propHandlers.every(h => h.isInitialValue());
          });
        }
      }

      const stylesUl = document.createElement("ul");
      stylesDiv.appendChild(stylesUl);
      for (const [property, value] of properties) {
        const handler = new PropHandler(property, value, demoDiv, onUpdate);
        propHandlers.push(handler);
        stylesUl.appendChild(handler.li);
      }

      stylesDiv.appendChild(resetBtn);

      const demoContainer = document.createElement("div");
      demoContainer.className = "demoContainer";
      demoContainer.appendChild(demoDiv);
      this.appendChild(demoContainer);
    } catch(err) {
      this.className = "error";
      this.innerText = `Error in interactive demo: ${err}`;
    }
  }
}

class PropHandler {
  li;
  #demoEl;
  #checkbox;
  #textbox;
  #property;
  #initialValue;
  #value;
  #onUpdate;

  constructor(property, value, demoEl, onUpdate) {
    this.#property = property;
    this.#demoEl = demoEl;
    this.#initialValue = value;
    this.#onUpdate = onUpdate;

    this.li = document.createElement("li");

    this.#checkbox = document.createElement("input");
    this.#checkbox.id = window.crypto.randomUUID();
    this.#checkbox.type = "checkbox";
    this.#checkbox.checked = true;
    this.#checkbox.addEventListener("change", () => {
      this.#update();
    });
    this.li.append(this.#checkbox);

    const propertyLabel = document.createElement("label");
    propertyLabel.className = "property";
    propertyLabel.htmlFor = this.#checkbox.id;
    this.li.append(propertyLabel);

    const propertyName = document.createElement("span");
    propertyName.className = "propertyName";
    propertyName.append(`${property}`);
    propertyLabel.append(propertyName);
    
    propertyLabel.append(document.createTextNode(": "));

    this.#textbox = document.createElement("input");
    this.#textbox.className = "value";
    this.#textbox.type = "text";
    this.#textbox.spellcheck = false;
    this.#textbox.value = value;
    this.#value = value;
    this.#textbox.addEventListener("change", () => {
      this.#value = this.#textbox.value = this.#textbox.value.trim();
      this.#update();
    });
    this.#textbox.addEventListener("keydown", evt => this.#handleKeyDown(evt));
    propertyLabel.append(this.#textbox);

    propertyLabel.append(document.createTextNode(";"));

    this.#update();
  }

  isInitialValue() {
    return this.#checkbox.checked && this.#value === this.#initialValue;
  }

  reset() {
    this.#value = this.#textbox.value = this.#initialValue;
    this.#checkbox.checked = true;
    this.#update();
  }

  #handleKeyDown(evt) {
    if (evt.key === "ArrowUp" || evt.key === "ArrowDown") {
      let lastTokenStart = 0;
      let inToken = false;
      for (let i = 0; i < evt.target.selectionStart; i++) {
        if (evt.target.value[i].trim() === "") {
          inToken = false;
        } else if (!inToken) {
          lastTokenStart = i;
          inToken = true;
        }
      }

      const token = evt.target.value.slice(lastTokenStart).split()[0];
      const match = /^([+-]?(?:\d+|\d*\.(\d+)))(\w+)?$/.exec(token);
      if (match === null) {
        return;
      }

      const prefix = evt.target.value.slice(0, lastTokenStart);
      const suffix = evt.target.value.slice(lastTokenStart + token.length);
      let value = Number(match[1]);
      let precision = match[2]?.length ?? 0;
      let delta;
      if (evt.shiftKey && !evt.ctrlKey) {
        delta = 10;
      } else if (evt.ctrlKey) {
        delta = 0.1;
        precision = Math.max(precision, 1);
      } else {
        delta = 1;
      }
      value += (evt.key === "ArrowUp") ? delta : -1 * delta;

      const stringValue = value.toFixed(precision);
      evt.target.value = this.#value = prefix + stringValue + (match[3] ?? "") + suffix;
      evt.target.selectionStart = evt.target.selectionEnd = prefix.length + stringValue.length;
      this.#update();

      evt.preventDefault();
    } else if (evt.key === "Escape") {
      evt.preventDefault();
      evt.target.value = this.#value;
      evt.target.blur();
    } else if (evt.key === "Enter") {
      evt.preventDefault();
      evt.target.blur();
    }
  }

  #update() {
    const supported = CSS.supports(this.#property, this.#value);
    this.li.classList.toggle("unsupported", !supported);
    this.li.classList.toggle("disabled", !this.#checkbox.checked);
    this.#demoEl.style[this.#property] = (this.#checkbox.checked && supported) ? this.#value : "";
    this.#onUpdate();
  }
}

function parseProperties(properties) {
  // Preprocessing
  properties = properties.trim();
  if (properties.endsWith(";")) {
    properties = properties.slice(0, -1);
  }

  const map = new Map();
  for (const prop of properties.split(";")) {
    const matches = /^\s*([a-zA-z-]+)\s*:\s*([^;}]+)$/.exec(prop);
    if (matches === null) {
      throw new Error("Syntax error in properties");
    }
    map.set(matches[1], matches[2].trim());
  }
  return map;
}

customElements.define("interactive-demo", InteractiveDemo);