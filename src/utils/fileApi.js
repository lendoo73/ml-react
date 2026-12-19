export const sendFileToAPI = async (file, endpoint, fieldName = "image", responseParser) => {
    if (!file) return;

    const formData = new FormData();
    formData.append(fieldName, file, file.name);

    try {
        const response = await fetch(endpoint, {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = responseParser ? await responseParser(response) : await response.json();
        return data;
    } catch (error) {
        console.error("Error sending file:", error);
        throw error;
    }
};
