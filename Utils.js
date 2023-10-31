class Utils {

    /**
     * Get the current date as a string
     * @param {number} increment - The number of days to increment the date by
     * @returns {string} The date as a string EG 2020-01-01
     */
    static getDateAsString(increment) {
        const date = new Date();
        if (increment) {
            date.setDate(date.getDate() + increment);
        }
        return date.toISOString().split('T')[0];
    }

    static md5(string) {
        // Use CryptoJS MD5 method
        const hash = CryptoJS.MD5(string);
        return hash.toString(CryptoJS.enc.Hex);
    }

}