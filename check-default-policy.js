(() => {

    const holder = document.getElementById('default-policy-check');

    if (!holder) {
        return;
    }

    // This check runs PHP (netsh) on the local dev machine, so it only means
    // anything when the page is served from there. Elsewhere (GitHub Pages, phone)
    // leave the box empty rather than showing "Fetch failed".
    if (location.hostname !== 'dev.testsite.com') {
        return;
    }

    // Function to update the div content and background color
    function updateDiv(content, bgColor, textColor) {
        holder.textContent = content;
        holder.style.backgroundColor = bgColor;
        holder.style.color = textColor ? textColor : '';
    }

    // Function to update the div content and background color
    function checkNow() {

        if (!holder.textContent.trim()) {
            updateDiv('Checking...', 'yellow', 'black');
        }

        fetch('//dev.testsite.com/f/websocket-starlink-ping/server-side/check-default-policy.php')
            .then(response => {
                if (response.status === 200) {
                    return response.text();
                } else {
                    updateDiv('Fetch failed', 'red', 'white');
                    throw new Error('Fetch failed');
                }
            })
            .then(data => {
                if (data === 'SUCCESS') {
                    // If the fetch result is "SUCCESS", update the div
                    updateDiv('POLICY', '', 'green');
                } else {
                    // Handle other cases if needed
                    updateDiv('POLICY', 'red', 'white');
                }
            })
            .catch(error => {
                console.error('Fetch error:', error);
                // Handle the error if necessary
                updateDiv('Fetch failed:' + JSON.stringify(error), 'red', 'white');
            });

    }

    // Update every 5 minutes
    setInterval(checkNow, 5 * 60 * 1000);
    checkNow();

})();
