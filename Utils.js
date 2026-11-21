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

    /**
     * Binary search: index of the first element of the sorted `array` whose key
     * is >= value (array.length if none)
     */
    static lowerBound(array, value, key = (x) => x) {
        let lo = 0;
        let hi = array.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (key(array[mid]) < value) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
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

    static roundToTwoSignificantFigures(number) {
        if (isNaN(number) || number === 0) {
            // If the input is not a valid number or is zero, return it as is
            return number;
        }

        // Round to two significant figures (toPrecision avoids float noise like 0.7000000000000001)
        return Number(number.toPrecision(2));
    }

}