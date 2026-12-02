export async function pickLocalImages(multiple = false): Promise<string[]> {
  if (typeof document === "undefined") return [];

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = multiple;

    input.onchange = async () => {
      const files = input.files;
      if (!files || files.length === 0) {
        resolve([]);
        return;
      }

      const readPromises = Array.from(files).map(
        (file) =>
          new Promise<string>((res) => {
            const reader = new FileReader();
            reader.onload = () => {
              res(typeof reader.result === "string" ? reader.result : "");
            };
            reader.onerror = () => res("");
            reader.readAsDataURL(file);
          }),
      );

      const results = await Promise.all(readPromises);
      resolve(results.filter(Boolean));
    };

    input.oncancel = () => {
      resolve([]);
    };

    input.click();
  });
}
