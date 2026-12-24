/** The address if it's a normal web link, otherwise null. Links people post must never run code. */
export const webUrl = (value) => (/^https?:\/\//i.test(value ?? '') ? value : null);
