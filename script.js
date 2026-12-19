// =====================================
// 1. ПОДКЛЮЧЕНИЕ SUPABASE
// =====================================

const SUPABASE_URL = "https://wcptuyzosyvshbqolmrt.supabase.co";
const SUPABASE_KEY = "sb_publishable_c9aR2w-Gn0sQ3NLAi8qeXQ_nPbuWkI9";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


// =====================================
// 2. HTML-ЭЛЕМЕНТЫ
// =====================================

const authScreen = document.querySelector("#authScreen");
const wishlistsScreen = document.querySelector("#wishlistsScreen");
const formScreen = document.querySelector("#form");
const wishlistScreen = document.querySelector("#wishlistScreen");

const authForm = document.querySelector("#authForm");
const authEmail = document.querySelector("#authEmail");
const authPassword = document.querySelector("#authPassword");
const authTitle = document.querySelector("#authTitle");
const authDescription = document.querySelector("#authDescription");
const authSubmitBtn = document.querySelector("#authSubmitBtn");
const authMessage = document.querySelector("#authMessage");
const switchAuthBtn = document.querySelector("#switchAuthBtn");
const logoutBtn = document.querySelector("#logoutBtn");

const wishlistsContainer = document.querySelector("#wishlistsContainer");
const newWishlistBtn = document.querySelector("#newWishlistBtn");
const backToWishlistsBtn = document.querySelector("#backToWishlistsBtn");

const wishlistForm = document.querySelector("#wishlistForm");
const wishlistFormTitle = document.querySelector("#wishlistFormTitle");
const wishlistName = document.querySelector("#wishlistName");
const holiday = document.querySelector("#holiday");
const comment = document.querySelector("#comment");
const cancelWishlistBtn = document.querySelector("#cancelWishlistBtn");

const wishlistTitle = document.querySelector("#wishlistTitle");
const wishlistDescription = document.querySelector("#wishlistDescription");
const wishesContainer = document.querySelector("#wishesContainer");

const wishForm = document.querySelector("#wishForm");
const wishName = document.querySelector("#wishName");
const wishDescription = document.querySelector("#wishDescription");
const wishLink = document.querySelector("#wishLink");
const wishImage = document.querySelector("#wishImage");

const addWishBtn = document.querySelector("#addWishBtn");
const cancelWishBtn = document.querySelector("#cancelWishBtn");

const shareWishlistBtn = document.querySelector("#shareWishlistBtn");
const publicWishlistMessage = document.querySelector("#publicWishlistMessage");


// =====================================
// 3. ДАННЫЕ
// =====================================

let currentUser = null;
let wishlists = [];
let currentWishlistId = null;
let editingWishId = null;
let editingWishlistId = null;
let isRegisterMode = false;
let publicWishlistMode = false;


// =====================================
// ОПТИМИЗАЦИЯ И ЗАГРУЗКА ФОТОГРАФИЙ
// =====================================

const IMAGE_BUCKET = "wish_images";
const MAX_IMAGE_SIDE = 1400;
const IMAGE_QUALITY = 0.82;

// Уменьшаем фото на устройстве до отправки в Supabase.
// GIF оставляем без изменений, чтобы не терять анимацию.
async function prepareImageForUpload(file) {
    if (!file || !file.type.startsWith("image/")) {
        throw new Error("Пожалуйста, выбери файл изображения.");
    }

    if (file.type === "image/gif" || file.type === "image/svg+xml") {
        return file;
    }

    let image;
    let objectUrl;

    try {
        if ("createImageBitmap" in window) {
            image = await createImageBitmap(file);
        } else {
            objectUrl = URL.createObjectURL(file);
            image = await new Promise(function(resolve, reject) {
                const img = new Image();
                img.onload = function() {
                    resolve(img);
                };
                img.onerror = function() {
                    reject(new Error("Не удалось открыть изображение."));
                };
                img.src = objectUrl;
            });
        }

        const scale = Math.min(
            1,
            MAX_IMAGE_SIDE / Math.max(image.width, image.height)
        );

        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        if (!context) {
            throw new Error("Браузер не смог обработать изображение.");
        }

        context.drawImage(image, 0, 0, width, height);

        const blob = await new Promise(function(resolve, reject) {
            canvas.toBlob(function(result) {
                if (result) {
                    resolve(result);
                } else {
                    reject(new Error("Не удалось сжать изображение."));
                }
            }, "image/webp", IMAGE_QUALITY);
        });

        // Если браузер не поддерживает WebP, используем JPEG.
        if (blob.type === "image/webp") {
            return blob;
        }

        const jpegBlob = await new Promise(function(resolve, reject) {
            canvas.toBlob(function(result) {
                if (result) {
                    resolve(result);
                } else {
                    reject(new Error("Не удалось подготовить изображение."));
                }
            }, "image/jpeg", IMAGE_QUALITY);
        });

        return jpegBlob;

    } finally {
        if (image && typeof image.close === "function") {
            image.close();
        }

        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }
    }
}


// Загружаем обработанное изображение в Supabase Storage.
async function uploadWishImage(file) {
    const optimizedFile = await prepareImageForUpload(file);

    const extension = optimizedFile.type === "image/webp"
        ? "webp"
        : optimizedFile.type === "image/jpeg"
            ? "jpg"
            : (file.name.split(".").pop() || "img")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");

    const fileName = crypto.randomUUID() + "." + extension;
    const filePath = currentUser.id + "/" + fileName;

    const { error: uploadError } = await supabaseClient
        .storage
        .from(IMAGE_BUCKET)
        .upload(filePath, optimizedFile, {
            cacheControl: "31536000",
            contentType: optimizedFile.type || file.type,
            upsert: false
        });

    if (uploadError) {
        throw new Error(
            "Не удалось загрузить фотографию: " + uploadError.message
        );
    }

    const { data } = supabaseClient
        .storage
        .from(IMAGE_BUCKET)
        .getPublicUrl(filePath);

    return data.publicUrl;
}


// =====================================
// 4. ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ
// =====================================

function showScreen(screen) {
    document.querySelectorAll(".screen").forEach(function(item) {
        item.classList.remove("active");
        item.scrollTop = 0;
    });

    screen.classList.add("active");
    screen.scrollTop = 0;
}


// =====================================
// 5. РЕГИСТРАЦИЯ И ВХОД
// =====================================

switchAuthBtn.addEventListener("click", function() {
    isRegisterMode = !isRegisterMode;
    authForm.reset();
    authMessage.textContent = "";

    if (isRegisterMode) {
        authTitle.textContent = "Регистрация";
        authDescription.textContent = "Создай свой аккаунт";
        authSubmitBtn.textContent = "Зарегистрироваться";
        switchAuthBtn.textContent = "Уже есть аккаунт? Войти";
    } else {
        authTitle.textContent = "Вход";
        authDescription.textContent = "Войди в свой аккаунт";
        authSubmitBtn.textContent = "Войти";
        switchAuthBtn.textContent = "Нет аккаунта? Зарегистрироваться";
    }
});

authForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    authMessage.textContent = "Подождите...";

    const email = authEmail.value.trim();
    const password = authPassword.value;

    let result;

    if (isRegisterMode) {
        result = await supabaseClient.auth.signUp({
            email,
            password
        });
    } else {
        result = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });
    }

    if (result.error) {
        authMessage.textContent = result.error.message;
        return;
    }

    if (result.data.session) {
        currentUser = result.data.session.user;
        authMessage.textContent = "";
        publicWishlistMode = false;

        await loadWishlists();
        showScreen(wishlistsScreen);
    } else {
        authMessage.textContent =
            "Регистрация прошла. Если требуется, проверь почту.";
    }
});


// =====================================
// 6. ВЫХОД ИЗ АККАУНТА
// =====================================

logoutBtn.addEventListener("click", async function() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    currentUser = null;
    wishlists = [];
    currentWishlistId = null;
    publicWishlistMode = false;

    authForm.reset();
    showScreen(authScreen);
});


// =====================================
// 7. ЗАГРУЗКА ВИШЛИСТОВ ИЗ БАЗЫ
// =====================================

async function loadWishlists() {
    const { data, error } = await supabaseClient
        .from("wishlists")
        .select(`
            id,
            name,
            holiday,
            comment,
            share_id,
            is_public,
            created_at,
            wishes (
                id,
                name,
                description,
                link,
                image_url
            )
        `)
        .eq("owner_id", currentUser.id)
        .order("created_at", { ascending: false });

    if (error) {
        alert("Не удалось загрузить вишлисты: " + error.message);
        return false;
    }

    wishlists = data || [];

    wishlists.forEach(function(wishlist) {
        wishlist.wishes = wishlist.wishes || [];
    });

    renderWishlists();
    return true;
}


// =====================================
// 8. ОТОБРАЖЕНИЕ ВСЕХ ВИШЛИСТОВ
// =====================================

function renderWishlists() {
    wishlistsContainer.innerHTML = "";

    wishlists.forEach(function(wishlist) {
        const card = document.createElement("article");
        card.className = "wishlist-card";

        const screenContent = document.createElement("div");
        screenContent.className = "monitor-screen-content";

        const title = document.createElement("h2");
        title.textContent = wishlist.name;

        const description = document.createElement("p");
        description.textContent = wishlist.comment || "";

        const count = document.createElement("p");
        count.textContent = "Желаний: " + wishlist.wishes.length;

        const actions = document.createElement("div");
        actions.className = "monitor-actions";

        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "open-monitor-btn";
        openBtn.textContent = "Открыть";

        openBtn.addEventListener("click", function() {
            publicWishlistMode = false;
            openWishlist(wishlist.id);
        });

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.textContent = "Редактировать";

        editBtn.addEventListener("click", function() {
            editWishlist(wishlist.id);
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "delete-monitor-btn";
        deleteBtn.textContent = "Удалить";

        deleteBtn.addEventListener("click", function() {
            deleteWishlist(wishlist.id);
        });

        actions.append(openBtn, editBtn, deleteBtn);
        screenContent.append(title, description, count, actions);

        const neck = document.createElement("div");
        neck.className = "monitor-neck";

        const base = document.createElement("div");
        base.className = "monitor-base";

        card.append(screenContent, neck, base);
        wishlistsContainer.append(card);
    });
}


// =====================================
// 9. СОЗДАНИЕ ВИШЛИСТА
// =====================================

function showWishlistForm() {
    editingWishlistId = null;
    wishlistForm.reset();
    wishlistFormTitle.textContent = "Создать вишлист";
    showScreen(formScreen);
}

newWishlistBtn.addEventListener("click", showWishlistForm);

wishlistForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const wishlistData = {
        name: wishlistName.value.trim(),
        holiday: holiday.value,
        comment: comment.value.trim()
    };

    if (editingWishlistId) {
        const { error } = await supabaseClient
            .from("wishlists")
            .update(wishlistData)
            .eq("id", editingWishlistId)
            .eq("owner_id", currentUser.id);

        if (error) {
            alert("Ошибка сохранения: " + error.message);
            return;
        }

        editingWishlistId = null;
        wishlistForm.reset();

        await loadWishlists();
        showScreen(wishlistsScreen);

    } else {
        const { data, error } = await supabaseClient
            .from("wishlists")
            .insert({
                ...wishlistData,
                owner_id: currentUser.id
            })
            .select()
            .single();

        if (error) {
            alert("Ошибка создания: " + error.message);
            return;
        }

        wishlistForm.reset();

        await loadWishlists();
        publicWishlistMode = false;
        openWishlist(data.id);
    }
});


// =====================================
// 10. РЕДАКТИРОВАНИЕ ВИШЛИСТА
// =====================================

function editWishlist(id) {
    const wishlist = wishlists.find(function(item) {
        return item.id === id;
    });

    if (!wishlist) return;

    editingWishlistId = id;
    wishlistName.value = wishlist.name;
    holiday.value = wishlist.holiday;
    comment.value = wishlist.comment || "";

    wishlistFormTitle.textContent = "Редактировать вишлист";
    showScreen(formScreen);
}


// =====================================
// 11. УДАЛЕНИЕ ВИШЛИСТА
// =====================================

async function deleteWishlist(id) {
    const wishlist = wishlists.find(function(item) {
        return item.id === id;
    });

    if (!wishlist) return;

    const confirmed = confirm(
        'Удалить вишлист "' + wishlist.name +
        '" и все желания внутри него?'
    );

    if (!confirmed) return;

    const { error } = await supabaseClient
        .from("wishlists")
        .delete()
        .eq("id", id)
        .eq("owner_id", currentUser.id);

    if (error) {
        alert("Ошибка удаления: " + error.message);
        return;
    }

    await loadWishlists();
}


// =====================================
// 12. ОТМЕНА ФОРМЫ ВИШЛИСТА
// =====================================

cancelWishlistBtn.addEventListener("click", function() {
    wishlistForm.reset();
    editingWishlistId = null;
    renderWishlists();
    showScreen(wishlistsScreen);
});


// =====================================
// 13. ОТКРЫТИЕ ВИШЛИСТА
// =====================================

function openWishlist(id) {
    const wishlist = wishlists.find(function(item) {
        return item.id === id;
    });

    if (!wishlist) return;

    currentWishlistId = id;
    wishlistTitle.textContent = wishlist.name;
    wishlistDescription.textContent = wishlist.comment || "";

    backToWishlistsBtn.hidden = publicWishlistMode;
    addWishBtn.hidden = publicWishlistMode;
    wishForm.hidden = true;
    shareWishlistBtn.hidden = publicWishlistMode;
    publicWishlistMessage.hidden = !publicWishlistMode;

    renderCurrentWishes();
    showScreen(wishlistScreen);
}


// =====================================
// 14. ПОИСК ТЕКУЩЕГО ВИШЛИСТА
// =====================================

function getCurrentWishlist() {
    return wishlists.find(function(item) {
        return item.id === currentWishlistId;
    });
}


// =====================================
// 15. ОТОБРАЖЕНИЕ ЖЕЛАНИЙ
// =====================================

function renderCurrentWishes() {
    const wishlist = getCurrentWishlist();

    if (!wishlist) return;

    wishesContainer.innerHTML = "";

    wishlist.wishes.forEach(function(wish) {
        renderWish(wish);
    });
}

function renderWish(wish) {
    const wishCard = document.createElement("div");
    wishCard.classList.add("wish-card");

    const title = document.createElement("h3");
    title.textContent = wish.name;
    wishCard.append(title);

    if (wish.description) {
        const description = document.createElement("p");
        description.textContent = wish.description;
        wishCard.append(description);
    }

    if (wish.link) {
        const link = document.createElement("a");
        link.href = wish.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Посмотреть товар";
        wishCard.append(link);
    }

    if (wish.image_url) {
        const image = document.createElement("img");
        image.src = wish.image_url;
        image.alt = wish.name;
        image.loading = "lazy";
        image.decoding = "async";
        wishCard.append(image);
    }

    if (!publicWishlistMode) {
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "secondary-btn";
        editBtn.textContent = "Редактировать";

        editBtn.addEventListener("click", function() {
            editingWishId = wish.id;
            wishName.value = wish.name;
            wishDescription.value = wish.description || "";
            wishLink.value = wish.link || "";
            wishImage.value = "";

            wishForm.hidden = false;
            wishForm.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "secondary-btn";
        deleteBtn.textContent = "Удалить";

        deleteBtn.addEventListener("click", function() {
            deleteWish(wish.id);
        });

        wishCard.append(editBtn, deleteBtn);
    }

    wishesContainer.append(wishCard);
}


// =====================================
// 16. ДОБАВЛЕНИЕ ЖЕЛАНИЯ
// =====================================

addWishBtn.addEventListener("click", function() {
    if (publicWishlistMode) return;

    editingWishId = null;
    wishForm.reset();
    wishForm.hidden = false;

    requestAnimationFrame(function() {
        wishForm.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        wishName.focus({
            preventScroll: true
        });
    });
});


// =====================================
// 17. ОТМЕНА ЖЕЛАНИЯ
// =====================================

cancelWishBtn.addEventListener("click", function() {
    wishForm.reset();
    wishForm.hidden = true;
    editingWishId = null;
});


// =====================================
// 18. СОХРАНЕНИЕ ЖЕЛАНИЯ
// =====================================

wishForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (publicWishlistMode) return;

    const wishlist = getCurrentWishlist();

    if (!wishlist) return;

    const submitButton = wishForm.querySelector('[type="submit"]');
    const originalButtonText = submitButton
        ? submitButton.textContent
        : "";

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Сохраняем...";
    }

    try {
        const file = wishImage.files[0];
        let imageUrl = null;

        // Если выбрано новое фото — загружаем его в Storage.
        if (file) {
            imageUrl = await uploadWishImage(file);

        // Если фото не выбрано при редактировании,
        // оставляем прежнее изображение.
        } else if (editingWishId) {
            const existingWish = wishlist.wishes.find(function(item) {
                return item.id === editingWishId;
            });

            imageUrl = existingWish
                ? existingWish.image_url
                : null;
        }

        const wishData = {
            name: wishName.value.trim(),
            description: wishDescription.value.trim(),
            link: wishLink.value.trim(),
            image_url: imageUrl
        };

        let saveError;

        if (editingWishId) {
            const result = await supabaseClient
                .from("wishes")
                .update(wishData)
                .eq("id", editingWishId)
                .eq("wishlist_id", wishlist.id);

            saveError = result.error;

        } else {
            const result = await supabaseClient
                .from("wishes")
                .insert({
                    ...wishData,
                    wishlist_id: wishlist.id
                });

            saveError = result.error;
        }

        if (saveError) {
            throw new Error(
                "Ошибка сохранения желания: " + saveError.message
            );
        }

        editingWishId = null;
        wishForm.reset();
        wishForm.hidden = true;

        const loaded = await loadWishlists();

        if (loaded) {
            openWishlist(currentWishlistId);
        } else {
            alert(
                "Желание сохранено, но список не удалось обновить. " +
                "Перезагрузи страницу."
            );
        }

    } catch (error) {
        alert(
            error.message ||
            "Не удалось сохранить желание. Попробуй ещё раз."
        );

    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = originalButtonText;
        }
    }
});


// =====================================
// 19. УДАЛЕНИЕ ЖЕЛАНИЯ
// =====================================

async function deleteWish(id) {
    const wishlist = getCurrentWishlist();

    if (!wishlist) return;

    const confirmed = confirm("Удалить это желание?");

    if (!confirmed) return;

    const { error } = await supabaseClient
        .from("wishes")
        .delete()
        .eq("id", id)
        .eq("wishlist_id", wishlist.id);

    if (error) {
        alert("Ошибка удаления: " + error.message);
        return;
    }

    await loadWishlists();
    openWishlist(currentWishlistId);
}


// =====================================
// 20. ВОЗВРАТ КО ВСЕМ ВИШЛИСТАМ
// =====================================

backToWishlistsBtn.addEventListener("click", function() {
    wishForm.reset();
    wishForm.hidden = true;
    editingWishId = null;
    currentWishlistId = null;
    publicWishlistMode = false;

    renderWishlists();
    showScreen(wishlistsScreen);
});


// =====================================
// 21. ПОДЕЛИТЬСЯ ВИШЛИСТОМ
// =====================================

shareWishlistBtn.addEventListener("click", async function() {
    const wishlist = getCurrentWishlist();

    if (!wishlist || !wishlist.share_id) {
        alert("Не удалось найти публичный идентификатор вишлиста.");
        return;
    }

    const shareUrl = new URL(window.location.href);
    shareUrl.search = "";
    shareUrl.searchParams.set("share", wishlist.share_id);

    try {
        await navigator.clipboard.writeText(shareUrl.toString());

        shareWishlistBtn.textContent = "Ссылка скопирована!";

        setTimeout(function() {
            shareWishlistBtn.textContent =
                "Скопировать ссылку на вишлист";
        }, 2500);

    } catch (error) {
        window.prompt(
            "Скопируй ссылку на вишлист:",
            shareUrl.toString()
        );
    }
});


// =====================================
// 22. ОТКРЫТИЕ ПУБЛИЧНОГО ВИШЛИСТА
// =====================================

async function openSharedWishlist(shareId) {
    const { data, error } = await supabaseClient
        .from("wishlists")
        .select(`
            id,
            name,
            holiday,
            comment,
            share_id,
            is_public,
            wishes (
                id,
                name,
                description,
                link,
                image_url
            )
        `)
        .eq("share_id", shareId)
        .eq("is_public", true)
        .maybeSingle();

    if (error || !data) {
        alert(
            "Не удалось открыть этот вишлист. " +
            "Возможно, ссылка неверная или доступ закрыт."
        );

        showScreen(authScreen);
        return;
    }

    data.wishes = data.wishes || [];
    wishlists = [data];
    currentWishlistId = data.id;
    publicWishlistMode = true;

    openWishlist(data.id);
}


// =====================================
// 23. ЗАПУСК ПРИ ОТКРЫТИИ САЙТА
// =====================================

async function initApp() {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get("share");

    if (shareId) {
        await openSharedWishlist(shareId);
        return;
    }

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        alert("Не удалось проверить авторизацию: " + error.message);
        showScreen(authScreen);
        return;
    }

    if (data.session) {
        currentUser = data.session.user;
        publicWishlistMode = false;

        await loadWishlists();
        showScreen(wishlistsScreen);

    } else {
        showScreen(authScreen);
    }
}

initApp();
