const defaultDemoContent = document.getElementById("default-demo-content");

// Light DOM contents:
// <interactive-demo>
//   <ul class="styles">
//     <li> <!-- might have class="unsupported" -->
//       <input type="checkbox">
//       <span class="property">(property name)</span>:
//       <input type="text">
//     </li>
//   </ul>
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

      const stylesUl = document.createElement("ul");
      stylesUl.className = "styles";
      this.appendChild(stylesUl);

      for (const [property, value] of properties) {
        stylesUl.appendChild(new Property(property, value, demoDiv).li);
      }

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

class Property {
  li;
  #property;
  #value;
  #checked = true;
  #demoEl;

  constructor(property, value, demoEl) {
    this.#property = property;
    this.#demoEl = demoEl;

    this.li = document.createElement("li");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    checkbox.addEventListener("change", () => {
      this.#checked = checkbox.checked;
      this.#update();
    });
    
    const propertyLabel = document.createElement("label");
    propertyLabel.className = "property";
    propertyLabel.append(checkbox);
    propertyLabel.append(`${property}`);
    this.li.append(propertyLabel);
    this.li.append(document.createTextNode(": "));

    const textbox = document.createElement("input");
    textbox.className = "value";
    textbox.type = "text";
    textbox.value = value;
    this.#value = value;
    textbox.addEventListener("change", () => {
      this.#value = textbox.value = textbox.value.trim();
      this.#update();
    });
    textbox.addEventListener("keydown", evt => this.#handleKeyDown(evt));
    this.li.append(textbox);

    this.li.append(document.createTextNode(";"));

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
    this.#demoEl.style[this.#property] = (this.#checked && supported) ? this.#value : "";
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