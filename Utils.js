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

    static prettySeconds(now, then) {

        const diff = Math.round(now - then)

        if (diff === 0) {
            return 'now'
        }

        if (diff > (1000 * 60 * 58)) {
            return `${(diff / 1000 / 60 / 60).toFixed(1).replace(/\.0+$/, '')} hr`
        } else if (diff > (1000 * 58)) {
            return `${(diff / 1000 / 60).toFixed(1).replace(/\.0+$/, '')} min`
        } else {
            return `${Math.round(diff / 1000)} sec`
        }

    }

}