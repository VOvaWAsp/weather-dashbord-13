// Обираємо React, оскільки він дозволяє створювати компоненти
// та автоматично оновлювати інтерфейс при зміні стану.

console.log("app.js підключено");

const apiKey = "a66281db80595ed12520a9c8df8e5b0a";
const apiUrl = "https://api.openweathermap.org/data/2.5/weather";
const forecastUrl = "https://api.openweathermap.org/data/2.5/forecast";

const weatherSearchForm = document.querySelector("#weather-search-form");
const cityInput = document.querySelector("#weather-input");
const error = document.querySelector(".error");
const containerSingle = document.querySelector("#current-weather");
const weatherImg = document.querySelector(".weather-img");

const saveCityButton = document.querySelector("#save-city-button");
const savedCitiesList = document.querySelector("#saved-cities-list");
const storageError = document.querySelector("#storage-error");

const weatherForm = document.querySelector("#weather-form");
const dayInput = document.querySelector("#day");
const tempInput = document.querySelector("#tempC");
const descriptionInput = document.querySelector("#description");
const recordsList = document.querySelector("#records-list");
const hottestDayButton = document.querySelector("#hottest-day-button");
const hottestDayResult = document.querySelector("#hottest-day-result");

const pageContainer = document.querySelector("#page-container");
const sections = {
    search: document.querySelector("#weather-search"),
    current: document.querySelector("#current-weather"),
    cities: document.querySelector("#saved-cities-section"),
    forecast: document.querySelector("#forecast"),
    manual: document.querySelector("#manual-weather"),
    api: document.querySelector("#api-weather")
};

const weatherRecords = [];
let savedCities = [];
let lastWeatherData = null;

// Переклади описів погоди
const weatherTranslations = {
    "clear sky": "Ясно",
    "few clouds": "Малохмарно",
    "scattered clouds": "Мінлива хмарність",
    "broken clouds": "Хмарно",
    "overcast clouds": "Похмуро",
    "shower rain": "Злива",
    "rain": "Дощ",
    "light rain": "Невеликий дощ",
    "moderate rain": "Помірний дощ",
    "heavy intensity rain": "Сильний дощ",
    "thunderstorm": "Гроза",
    "snow": "Сніг",
    "mist": "Туман",
    "fog": "Туман"
};

// Збереження масиву міст у LocalStorage
function saveToLocalStorage(items) {
    localStorage.setItem("savedCities", JSON.stringify(items));
}

// Завантаження міст із LocalStorage
function loadFromLocalStorage() {
    try {
        const raw = localStorage.getItem("savedCities");
        return raw ? JSON.parse(raw) : [];
    } catch (err) {
        console.error("Помилка читання LocalStorage:", err);
        return [];
    }
}

savedCities = loadFromLocalStorage();

// Оновлення блоку поточної погоди отриманими даними
function renderCurrentWeather(data) {
    lastWeatherData = data;

    const temperature = Math.round(data.main.temp);
    document.querySelector(".city").textContent = data.name;
    document.querySelector(".temp").textContent = `${temperature}°C`;

    const description = data.weather[0].description;
    document.querySelector(".description").textContent =
        weatherTranslations[description] || description;

    weatherImg.src =
        `https://openweathermap.org/img/wn/${data.weather[0].icon}@4x.png`;
    weatherImg.alt = description;

    containerSingle.classList.remove("cold", "warm", "mild");

    if (temperature <= 10) {
        containerSingle.classList.add("cold");
    } else if (temperature >= 25) {
        containerSingle.classList.add("warm");
    } else {
        containerSingle.classList.add("mild");
    }

    containerSingle.style.display = "block";
}

// Отримання поточної погоди за назвою міста
async function getWeather(city) {
    try {
        const response = await fetch(
            `${apiUrl}?q=${encodeURIComponent(city)}&appid=${apiKey}&units=metric&lang=ua`
        );
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Місто не знайдено");
        }

        renderCurrentWeather(data);
        error.style.display = "none";
        return data;
    } catch (err) {
        console.error("Помилка отримання поточної погоди:", err);
        lastWeatherData = null;
        error.textContent =
            "Не вдалося знайти місто. Перевірте назву та спробуйте ще раз.";
        error.style.display = "block";
        containerSingle.style.display = "none";
        return null;
    }
}

// Відкриття бази даних IndexedDB
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("WeatherDashboardDB", 1);

        request.onupgradeneeded = event => {
            const db = event.target.result;

            if (!db.objectStoreNames.contains("cities")) {
                db.createObjectStore("cities", { keyPath: "id" });
            }
        };

        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => db.close();
            resolve(db);
        };

        request.onerror = () => reject(request.error);
        request.onblocked = () => {
            console.warn("Відкриття бази IndexedDB заблоковано.");
        };
    });
}

// Додавання нового міста до IndexedDB
async function addItem(item) {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("cities", "readwrite");
        transaction.objectStore("cities").put(item);
        transaction.oncomplete = () => {
            db.close();
            resolve();
        };
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

// Оновлення інформації про місто
async function updateItem(item) {
    return addItem(item);
}

// Отримання всіх збережених міст
async function getAllItems() {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("cities", "readonly");
        const request = transaction.objectStore("cities").getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        transaction.oncomplete = () => db.close();
        transaction.onabort = () => reject(transaction.error);
    });
}

// Видалення міста за його ідентифікатором
async function deleteItem(id) {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("cities", "readwrite");
        transaction.objectStore("cities").delete(id);

        transaction.oncomplete = () => {
            db.close();
            resolve();
        };
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

// Одноразове перенесення міст із LocalStorage до IndexedDB
async function migrateLocalStorageToIndexedDB() {
    if (localStorage.getItem("citiesMigrated") === "true") {
        return;
    }

    const indexedCities = await getAllItems();
    const localCities = loadFromLocalStorage();

    if (indexedCities.length === 0 && localCities.length > 0) {
        for (const city of localCities) {
            await addItem(city);
        }
        console.log("Міста перенесено до IndexedDB");
    }

    localStorage.setItem("citiesMigrated", "true");
}

// Створення об'єкта міста з даних OpenWeather API
function createCityObject(data, existingCity = null) {
    return {
        id: existingCity ? existingCity.id : crypto.randomUUID(),
        name: data.name,
        lat: data.coord.lat,
        lon: data.coord.lon,
        temperature: Math.round(data.main.temp),
        weatherCode: data.weather[0].id,
        time: new Date(data.dt * 1000).toISOString()
    };
}

// Додавання або оновлення міста в IndexedDB
async function saveCity() {
    if (!lastWeatherData) {
        error.textContent = "Спочатку знайдіть місто.";
        error.style.display = "block";
        return;
    }

    try {
        const cities = await getAllItems();
        const existingCity = cities.find(
            city => city.name.toLowerCase() ===
                lastWeatherData.name.toLowerCase()
        );

        const city = createCityObject(lastWeatherData, existingCity);

        if (existingCity) {
            await updateItem(city);
        } else {
            await addItem(city);
        }

        await refreshSavedCities();
        storageError.style.display = "none";
        console.log("Місто збережено:", city);
    } catch (err) {
        console.error("Помилка збереження міста:", err);
        storageError.textContent = "Не вдалося зберегти місто.";
        storageError.style.display = "block";
    }
}

// Відображення збережених міст
function renderSavedCities(cities) {
    savedCitiesList.replaceChildren();

    if (cities.length === 0) {
        const message = document.createElement("p");
        message.textContent = "Поки що немає збережених міст.";
        savedCitiesList.append(message);
        return;
    }

    cities.forEach(city => {
        const card = document.createElement("article");
        card.classList.add("forecast-card");

        const name = document.createElement("h3");
        name.textContent = city.name;

        const temperature = document.createElement("p");
        temperature.textContent = `${city.temperature}°C`;

        const coordinates = document.createElement("p");
        coordinates.textContent =
            `Координати: ${city.lat}, ${city.lon}`;

        const time = document.createElement("small");
        time.textContent = `Оновлено: ${city.time}`;

        const detailsLink = document.createElement("a");
        detailsLink.href = `#/cities/${encodeURIComponent(city.id)}`;
        detailsLink.textContent = "Переглянути прогноз";
        detailsLink.dataset.link = "";

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Видалити";

        deleteButton.addEventListener("click", async () => {
            try {
                await deleteItem(city.id);
                await refreshSavedCities();
                console.log("Місто видалено:", city.name);
            } catch (err) {
                console.error("Помилка видалення:", err);
                storageError.textContent = "Не вдалося видалити місто.";
                storageError.style.display = "block";
            }
        });

        card.append(
            name,
            temperature,
            coordinates,
            time,
            detailsLink,
            deleteButton
        );

        savedCitiesList.append(card);
    });
}

// Оновлення списку міст із IndexedDB
async function refreshSavedCities() {
    savedCities = await getAllItems();
    renderSavedCities(savedCities);
}

// Початкова ініціалізація збережених міст
async function initSavedCities() {
    try {
        await migrateLocalStorageToIndexedDB();
        await refreshSavedCities();
        storageError.style.display = "none";
    } catch (err) {
        console.error("Помилка роботи IndexedDB:", err);
        storageError.textContent =
            "Не вдалося відкрити базу даних. Збереження міст недоступне.";
        storageError.style.display = "block";
    }
}

saveCityButton.addEventListener("click", saveCity);
initSavedCities();

// React-компонент однієї картки прогнозу
function WeatherCard({
    day,
    tempC,
    description,
    icon,
    showFahrenheit,
    onToggle
}) {
    const tempF = (tempC * 9) / 5 + 32;

    return (
        <article
            className={`forecast-card ${tempC <= 10 ? "cold" : ""}`}
            onClick={onToggle}
            role="button"
            tabIndex="0"
            onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onToggle();
                }
            }}
        >
            <h3>{day}</h3>
            <img
                className="forecast-icon"
                src={`https://openweathermap.org/img/wn/${icon}@2x.png`}
                alt={description}
            />
            <p>
                {tempC}°C
                {showFahrenheit && ` / ${tempF.toFixed(1)}°F`}
            </p>
            <p>{description}</p>
            <small>Натисніть, щоб показати °F</small>
        </article>
    );
}

// React-компонент прогнозу погоди
function WeatherApp() {
    const [forecastData, setForecastData] = React.useState([]);
    const [averageTemp, setAverageTemp] = React.useState(null);
    const [forecastError, setForecastError] = React.useState("");
    const [loading, setLoading] = React.useState(false);

    function toggleFahrenheit(id) {
        setForecastData(currentData =>
            currentData.map(item =>
                item.id === id
                    ? { ...item, showFahrenheit: !item.showFahrenheit }
                    : item
            )
        );
    }

    // Отримання прогнозу за назвою міста або координатами
    async function getForecast(cityOrCoordinates) {
        setLoading(true);
        setForecastError("");

        try {
            let requestUrl;

            if (
                typeof cityOrCoordinates === "object" &&
                cityOrCoordinates !== null
            ) {
                requestUrl =
                    `${forecastUrl}?lat=${cityOrCoordinates.lat}` +
                    `&lon=${cityOrCoordinates.lon}&appid=${apiKey}&units=metric&lang=ua`;
            } else {
                requestUrl =
                    `${forecastUrl}?q=${encodeURIComponent(cityOrCoordinates)}` +
                    `&appid=${apiKey}&units=metric&lang=ua`;
            }

            const response = await fetch(requestUrl);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Не вдалося отримати прогноз");
            }

            const newForecastData = data.list
                .filter((item, index) => index % 4 === 0)
                .slice(0, 7)
                .map(item => ({
                    id: item.dt,
                    day: new Date(item.dt * 1000).toLocaleString("uk-UA", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit"
                    }),
                    tempC: Math.round(item.main.temp),
                    description:
                        weatherTranslations[item.weather[0].description] ||
                        item.weather[0].description,
                    icon: item.weather[0].icon,
                    showFahrenheit: false
                }));

            setForecastData(newForecastData);

            if (newForecastData.length > 0) {
                const total = newForecastData.reduce(
                    (sum, item) => sum + item.tempC,
                    0
                );
                setAverageTemp((total / newForecastData.length).toFixed(1));
            } else {
                setAverageTemp(null);
            }

            console.log("Масив даних прогнозу:", newForecastData);
        } catch (err) {
            console.error("Помилка отримання прогнозу:", err);
            setForecastData([]);
            setAverageTemp(null);
            setForecastError("Не вдалося завантажити прогноз погоди.");
        } finally {
            setLoading(false);
        }
    }

    React.useEffect(() => {
        function handleWeatherSearch(event) {
            getForecast(event.detail);
        }

        document.addEventListener("weather-search", handleWeatherSearch);

        return () => {
            document.removeEventListener("weather-search", handleWeatherSearch);
        };
    }, []);

    return (
        <div>
            <h2 className="title">Прогноз погоди</h2>

            {loading && <p>Завантаження прогнозу...</p>}
            {forecastError && <p className="error">{forecastError}</p>}

            {!loading && !forecastError && forecastData.length === 0 && (
                <p>Введіть назву міста, щоб побачити прогноз.</p>
            )}

            {forecastData.length > 0 && (
                <>
                    <p id="avg-temp">
                        Середня температура: {averageTemp}°C
                    </p>

                    <div className="forecast-grid">
                        {forecastData.map(item => (
                            <WeatherCard
                                key={item.id}
                                day={item.day}
                                tempC={item.tempC}
                                description={item.description}
                                icon={item.icon}
                                showFahrenheit={item.showFahrenheit}
                                onToggle={() => toggleFahrenheit(item.id)}
                            />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

// Створення React-root виконується лише один раз
const forecastRoot = ReactDOM.createRoot(
    document.querySelector("#forecast")
);
forecastRoot.render(<WeatherApp />);

// Пошук погоди після відправлення форми
weatherSearchForm.addEventListener("submit", event => {
    event.preventDefault();
    searchCity();
});

async function searchCity() {
    const city = cityInput.value.trim();

    if (!city) {
        cityInput.setCustomValidity("Введіть назву міста.");
        cityInput.reportValidity();
        return;
    }

    cityInput.setCustomValidity("");

    const data = await getWeather(city);

    if (!data) {
        return;
    }

    localStorage.setItem("lastSelectedCity", data.name);

    document.dispatchEvent(
        new CustomEvent("weather-search", {
            detail: data.name
        })
    );

    weatherSearchForm.reset();
}

cityInput.addEventListener("input", () => {
    cityInput.setCustomValidity(
        cityInput.value.trim() === "" ? "Введіть назву міста." : ""
    );
});

// Відображення власних записів про погоду
function renderRecords(records) {
    recordsList.replaceChildren();

    records.forEach(record => {
        const card = document.createElement("article");
        card.classList.add("forecast-card");

        const dayTitle = document.createElement("h3");
        dayTitle.textContent = record.day;

        const temperature = document.createElement("p");
        temperature.textContent = `${record.tempC}°C`;

        const description = document.createElement("p");
        description.textContent = record.description || "Опис відсутній";

        card.append(dayTitle, temperature, description);
        recordsList.append(card);
    });
}

weatherForm.addEventListener("submit", event => {
    event.preventDefault();

    const newRecord = {
        day: dayInput.value.trim(),
        tempC: Number(tempInput.value),
        description: descriptionInput.value.trim()
    };

    weatherRecords.push(newRecord);
    renderRecords(weatherRecords);
    weatherForm.reset();
    tempInput.setCustomValidity("");
    hottestDayResult.textContent = "";
});

// Перевірка допустимого діапазону температури
tempInput.addEventListener("input", () => {
    const value = Number(tempInput.value);

    if (tempInput.value !== "" && (value < -50 || value > 50)) {
        tempInput.setCustomValidity(
            "Температура поза реалістичним діапазоном"
        );
    } else {
        tempInput.setCustomValidity("");
    }
});

// Пошук найтеплішого дня
hottestDayButton.addEventListener("click", () => {
    if (weatherRecords.length === 0) {
        hottestDayResult.textContent =
            "Спочатку додайте запис про погоду.";
        return;
    }

    const hottestDay = weatherRecords.reduce((max, record) =>
        record.tempC > max.tempC ? record : max
    );

    hottestDayResult.textContent =
        `Найтепліший день: ${hottestDay.day}, ` +
        `${hottestDay.tempC}°C. ${hottestDay.description}`;
});

// Open-Meteo API
const API_URL =
    "https://api.open-meteo.com/v1/forecast?latitude=50.45&longitude=30.52&current=temperature_2m,weather_code&timezone=auto";

const updateWeatherButton = document.querySelector("#update-weather-button");
const loadingMessage = document.querySelector("#loading-message");
const apiError = document.querySelector("#api-error");
const apiTemperature = document.querySelector("#api-temperature");
const apiDescription = document.querySelector("#api-description");
const apiTime = document.querySelector("#api-time");

const weatherCanvas = document.querySelector("#weather-canvas");
const ctx = weatherCanvas.getContext("2d");

const weatherCodes = {
    0: "Ясно",
    1: "Переважно ясно",
    2: "Мінлива хмарність",
    3: "Похмуро",
    45: "Туман",
    48: "Паморозевий туман",
    51: "Легка мряка",
    53: "Помірна мряка",
    55: "Сильна мряка",
    56: "Легка крижана мряка",
    57: "Сильна крижана мряка",
    61: "Невеликий дощ",
    63: "Помірний дощ",
    65: "Сильний дощ",
    66: "Легкий крижаний дощ",
    67: "Сильний крижаний дощ",
    71: "Невеликий сніг",
    73: "Помірний сніг",
    75: "Сильний сніг",
    77: "Снігові зерна",
    80: "Невеликий дощ",
    81: "Помірний дощ",
    82: "Сильна злива",
    85: "Невеликий снігопад",
    86: "Сильний снігопад",
    95: "Гроза",
    96: "Гроза з невеликим градом",
    99: "Гроза із сильним градом"
};

// Змінні для керування анімацією
let animationFrameId = null;
let currentWeatherCode = null;
let weatherParticles = [];

// Визначення типу погоди за кодом Open-Meteo
function getWeatherType(code) {
    if (code === 0 || code === 1) return "sun";
    if ([2, 3, 45, 48].includes(code)) return "cloud";

    if (
        (code >= 51 && code <= 67) ||
        (code >= 80 && code <= 82) ||
        (code >= 95 && code <= 99)
    ) {
        return "rain";
    }

    if (
        (code >= 71 && code <= 77) ||
        code === 85 ||
        code === 86
    ) {
        return "snow";
    }

    return "cloud";
}

// Створення частинок для дощу або снігу
function createWeatherParticles(type) {
    const particles = [];
    const count = type === "rain" ? 45 : 35;

    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * weatherCanvas.width,
            y: Math.random() * weatherCanvas.height,
            speed: type === "rain"
                ? 4 + Math.random() * 4
                : 1 + Math.random() * 2,
            size: type === "rain"
                ? 2 + Math.random() * 2
                : 2 + Math.random() * 3
        });
    }

    return particles;
}

// Малювання сонця
function drawSun(time) {
    const x = 300;
    const y = 85;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.0005);
    ctx.strokeStyle = "#ffb74d";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, -42);
        ctx.lineTo(0, -55);
        ctx.stroke();
    }

    ctx.restore();

    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fillStyle = "#ffb74d";
    ctx.fill();
}

// Малювання хмари
function drawCloud(time) {
    const x = 300 + Math.sin(time * 0.0005) * 35;
    const y = 85;

    ctx.fillStyle = "#90a4ae";
    ctx.beginPath();
    ctx.arc(x - 30, y, 22, 0, Math.PI * 2);
    ctx.arc(x, y - 15, 30, 0, Math.PI * 2);
    ctx.arc(x + 30, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 30, y - 2, 60, 24);
}

// Малювання дощу
function drawRain() {
    ctx.strokeStyle = "#2196f3";
    ctx.lineWidth = 2;

    weatherParticles.forEach(particle => {
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - 4, particle.y + 10);
        ctx.stroke();

        particle.y += particle.speed;

        if (particle.y > weatherCanvas.height) {
            particle.y = -10;
            particle.x = Math.random() * weatherCanvas.width;
        }
    });
}

// Малювання снігу
function drawSnow() {
    ctx.fillStyle = "#ffffff";

    weatherParticles.forEach(particle => {
        ctx.beginPath();
        ctx.arc(
            particle.x,
            particle.y,
            particle.size,
            0,
            Math.PI * 2
        );
        ctx.fill();

        particle.y += particle.speed;
        particle.x += Math.sin(particle.y * 0.02) * 0.5;

        if (particle.y > weatherCanvas.height) {
            particle.y = -5;
            particle.x = Math.random() * weatherCanvas.width;
        }
    });
}

// Очищення Canvas та малювання кадру анімації
function animateWeather(time) {
    ctx.clearRect(0, 0, weatherCanvas.width, weatherCanvas.height);
    ctx.fillStyle = "#e3f2fd";
    ctx.fillRect(0, 0, weatherCanvas.width, weatherCanvas.height);

    const weatherType = getWeatherType(currentWeatherCode);

    if (weatherType === "sun") {
        drawSun(time);
    } else if (weatherType === "cloud") {
        drawCloud(time);
    } else if (weatherType === "rain") {
        drawCloud(time);
        drawRain();
    } else if (weatherType === "snow") {
        drawCloud(time);
        drawSnow();
    }

    animationFrameId = requestAnimationFrame(animateWeather);
}

// Запуск анімації відповідно до погодного коду
function startWeatherAnimation(weatherCode) {
    stopWeatherAnimation();
    currentWeatherCode = weatherCode;

    const weatherType = getWeatherType(weatherCode);

    if (weatherType === "rain" || weatherType === "snow") {
        weatherParticles = createWeatherParticles(weatherType);
    } else {
        weatherParticles = [];
    }

    animationFrameId = requestAnimationFrame(animateWeather);
}

// Зупинка Canvas-анімації
function stopWeatherAnimation() {
    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }
}

// Відображення отриманих даних Open-Meteo
function renderWeather(data) {
    const temperature = data.current.temperature_2m;
    const weatherCode = data.current.weather_code;
    const time = data.current.time;

    startWeatherAnimation(weatherCode);

    apiTemperature.textContent = `Температура: ${temperature}°C`;
    apiDescription.textContent =
        `Погодні умови: ${weatherCodes[weatherCode] || "Невідомі погодні умови"}`;
    apiTime.textContent = `Час оновлення: ${time}`;
}

// Завантаження даних Open-Meteo
async function loadData() {
    loadingMessage.style.display = "block";
    loadingMessage.textContent = "Завантаження...";
    apiError.style.display = "none";
    updateWeatherButton.disabled = true;

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error(`Сервер відповів кодом ${response.status}`);
        }

        const data = await response.json();
        console.log("Дані Open-Meteo API:", data);
        renderWeather(data);
    } catch (err) {
        console.error("Помилка отримання прогнозу погоди:", err);
        apiError.textContent = "Не вдалося отримати прогноз погоди";
        apiError.style.display = "block";
    } finally {
        loadingMessage.style.display = "none";
        updateWeatherButton.disabled = false;
    }
}

updateWeatherButton.addEventListener("click", loadData);
loadData();

window.addEventListener("beforeunload", stopWeatherAnimation);

// Відображення потрібних секцій без видалення DOM-елементів.
// Це зберігає обробники подій та React-root.
function showSections(sectionNames) {
    Object.entries(sections).forEach(([name, element]) => {
        element.hidden = !sectionNames.includes(name);
    });
}

// Головна сторінка
async function renderHomePage() {
    showSections(["search", "current", "forecast", "manual", "api"]);

    const lastCity = localStorage.getItem("lastSelectedCity");

    if (lastCity) {
        const data = await getWeather(lastCity);

        if (data) {
            document.dispatchEvent(
                new CustomEvent("weather-search", {
                    detail: data.name
                })
            );
        }
    } else {
        containerSingle.style.display = "none";
    }
}

// Сторінка зі списком збережених міст
async function renderCitiesPage() {
    showSections(["cities"]);

    try {
        await refreshSavedCities();
        storageError.style.display = "none";
    } catch (err) {
        console.error("Помилка завантаження збережених міст:", err);
        storageError.textContent = "Не вдалося завантажити збережені міста.";
        storageError.style.display = "block";
    }
}

// Сторінка детальної інформації та прогнозу міста
async function renderCityDetailsPage(params) {
    showSections(["current", "forecast"]);

    const cityId = params.id;

    try {
        const cities = await getAllItems();
        const city = cities.find(item => String(item.id) === String(cityId));

        if (!city) {
            showSections([]);
            showRouteMessage("Збережене місто не знайдено.");
            return;
        }

        const response = await fetch(
            `${apiUrl}?lat=${city.lat}&lon=${city.lon}&appid=${apiKey}&units=metric&lang=ua`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Не вдалося отримати погоду");
        }

        renderCurrentWeather(data);

        document.dispatchEvent(
            new CustomEvent("weather-search", {
                detail: { lat: city.lat, lon: city.lon }
            })
        );
    } catch (err) {
        console.error("Помилка отримання деталей міста:", err);
        showSections([]);
        showRouteMessage("Не вдалося отримати прогноз для цього міста.");
    }
}

// Відображення повідомлення маршрутизації
function showRouteMessage(message) {
    clearRouteMessages();

    const element = document.createElement("div");
    element.classList.add("route-message");

    const title = document.createElement("h2");
    title.textContent = message;

    const link = document.createElement("a");
    link.href = "#/";
    link.textContent = "Повернутися на головну";
    link.dataset.link = "";

    element.append(title, link);
    pageContainer.prepend(element);
}

// Видалення попередніх повідомлень маршрутизації
function clearRouteMessages() {
    pageContainer.querySelectorAll(".route-message").forEach(element => {
        element.remove();
    });
}

// Таблиця маршрутів погодного дашборда
const routes = [
    { path: "/", view: renderHomePage },
    { path: "/cities", view: renderCitiesPage },
    { path: "/cities/:id", view: renderCityDetailsPage }
];

// Пошук маршруту та отримання динамічних параметрів
function matchRoute(path) {
    const pathParts = path.split("/").filter(Boolean);

    for (const route of routes) {
        const routeParts = route.path.split("/").filter(Boolean);

        if (routeParts.length !== pathParts.length) {
            continue;
        }

        const params = {};

        const isMatch = routeParts.every((part, index) => {
            if (part.startsWith(":")) {
                params[part.slice(1)] = decodeURIComponent(pathParts[index]);
                return true;
            }

            return part === pathParts[index];
        });

        if (isMatch) {
            return { view: route.view, params };
        }
    }

    return null;
}

// Відображення поточного маршруту
async function renderPage() {
    clearRouteMessages();

    const path = location.hash
        ? location.hash.slice(1)
        : "/";

    const route = matchRoute(path);

    if (!route) {
        showSections([]);
        showRouteMessage("Сторінку не знайдено.");
        return;
    }

    await route.view(route.params);
}

// Перехоплення кліків за внутрішніми посиланнями
document.addEventListener("click", event => {
    const link = event.target.closest("a[data-link]");

    if (!link) {
        return;
    }

    event.preventDefault();

    const target = link.getAttribute("href");

    if (location.hash === target) {
        renderPage();
    } else {
        location.hash = target;
    }
});

// Реакція на зміну маршруту та початкове відкриття сторінки
window.addEventListener("hashchange", renderPage);
renderPage();
