(() => {

    const holder = document.getElementById('time');

    if (!holder) {
        return;
    }

    function updateTime() {

        holder.textContent = new Date().toLocaleTimeString();

    }

    // Update every 1 second
    setInterval(updateTime, 1000);
    updateTime();

})();
